// Simple Domain — RELIC Web File Explorer Service (Sandbox por usuario + realpath anti-symlink)
import fsp from 'node:fs/promises';
import path from 'node:path';

export const WORKSPACES_ROOT = process.env.RELIC_WORKSPACES_DIR || '/app/workspaces';
export const DEFAULT_ADMIN_VPS_ROOTS = ['/app/relic_project', '/app/workspaces', '/app'];

const HIDDEN_NAMES = new Set(['.git', 'node_modules']);

function createFsError(statusCode, code, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export function isInsideRoot(resolvedTarget, resolvedRoot) {
  if (!resolvedTarget || !resolvedRoot) return false;
  if (resolvedRoot === path.sep) return resolvedTarget.startsWith(path.sep);
  return resolvedTarget === resolvedRoot || resolvedTarget.startsWith(resolvedRoot + path.sep);
}

function sanitizeUserId(userId) {
  const cleaned = String(userId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleaned)) {
    throw createFsError(400, 'ERR_INVALID_USER_ID', 'userId inválido para sandbox.');
  }
  return cleaned;
}

function isHiddenEntry(name) {
  return HIDDEN_NAMES.has(name) || name.startsWith('.env');
}

export class RelicFileExplorerService {
  constructor({ workspacesRoot = null, adminVpsRoots = null } = {}) {
    this.workspacesRoot = workspacesRoot;
    this.adminVpsRoots = adminVpsRoots;
  }

  getWorkspacesRoot() {
    return this.workspacesRoot || process.env.RELIC_WORKSPACES_DIR || WORKSPACES_ROOT;
  }

  getAdminRootsConfig() {
    if (Array.isArray(this.adminVpsRoots)) return this.adminVpsRoots;
    const raw = process.env.ADMIN_VPS_ROOTS;
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return raw.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return DEFAULT_ADMIN_VPS_ROOTS;
  }

  async resolveAdminRoots() {
    const candidates = this.getAdminRootsConfig();
    const resolved = [];
    for (const candidate of candidates) {
      try {
        const real = await fsp.realpath(path.resolve(candidate));
        if (!resolved.includes(real)) resolved.push(real);
      } catch (err) {
        // Ignorar directorios configurados que no existen o no son accesibles
        void err;
      }
    }
    return resolved;
  }

  async ensureUserSandbox(userId) {
    const safeUserId = sanitizeUserId(userId);
    const targetDir = path.join(path.resolve(this.getWorkspacesRoot()), safeUserId);
    await fsp.mkdir(targetDir, { recursive: true });
    return await fsp.realpath(targetDir);
  }

  async _resolveAuthorizedTarget(user, requestedPath = '') {
    const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
    const rawReq = String(requestedPath ?? '').trim();

    if (isAdmin) {
      const roots = await this.resolveAdminRoots();
      if (roots.length === 0) {
        throw createFsError(404, 'ERR_NO_ADMIN_ROOTS', 'No hay raíces de explorador disponibles.');
      }
      const candidate = rawReq
        ? (path.isAbsolute(rawReq) ? rawReq : path.resolve(roots[0], rawReq))
        : roots[0];
      let resolvedTarget;
      try {
        resolvedTarget = await fsp.realpath(candidate);
      } catch (err) {
        throw createFsError(404, 'ERR_PATH_NOT_FOUND', `Ruta no encontrada: ${err.message}`);
      }
      const allowed = roots.some((root) => isInsideRoot(resolvedTarget, root));
      if (!allowed) {
        throw createFsError(403, 'ERR_PATH_FORBIDDEN', 'Acceso denegado: ruta fuera de las raíces permitidas.');
      }
      return { resolvedTarget, sandboxRoot: null, roots };
    }

    const sandboxRoot = await this.ensureUserSandbox(user?.id);
    const candidate = rawReq
      ? (path.isAbsolute(rawReq) ? rawReq : path.resolve(sandboxRoot, rawReq))
      : sandboxRoot;
    let resolvedTarget;
    try {
      resolvedTarget = await fsp.realpath(candidate);
    } catch (err) {
      throw createFsError(404, 'ERR_PATH_NOT_FOUND', `Ruta no encontrada: ${err.message}`);
    }
    if (!isInsideRoot(resolvedTarget, sandboxRoot)) {
      throw createFsError(403, 'ERR_PATH_FORBIDDEN', 'Acceso denegado: intento de escape del sandbox.');
    }
    return { resolvedTarget, sandboxRoot, roots: [sandboxRoot] };
  }

  async browse({ user, requestedPath = '' }) {
    if (!user) {
      throw createFsError(401, 'ERR_UNAUTHORIZED', 'Usuario no autenticado.');
    }
    const { resolvedTarget, sandboxRoot, roots } = await this._resolveAuthorizedTarget(user, requestedPath);

    let entries;
    try {
      entries = await fsp.readdir(resolvedTarget, { withFileTypes: true });
    } catch (err) {
      throw createFsError(400, 'ERR_READ_DIR', `No se pudo leer el directorio: ${err.message}`);
    }

    const items = [];
    for (const entry of entries) {
      if (isHiddenEntry(entry.name)) continue;
      const fullPath = path.join(resolvedTarget, entry.name);
      let isDirectory = entry.isDirectory();
      let sizeBytes = 0;
      try {
        const st = await fsp.stat(fullPath);
        isDirectory = isDirectory || st.isDirectory();
        sizeBytes = isDirectory ? 0 : st.size;
      } catch (err) {
        // Symlink roto o inaccesible: reportar con sizeBytes = 0
        void err;
      }
      items.push({ name: entry.name, path: fullPath, isDirectory, sizeBytes });
    }

    items.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    return { currentPath: resolvedTarget, sandboxRoot, roots, items };
  }

  async createFolder({ user, parentPath = '', name = '' }) {
    if (!user) {
      throw createFsError(401, 'ERR_UNAUTHORIZED', 'Usuario no autenticado.');
    }
    const cleanName = String(name ?? '').trim();
    if (!cleanName || cleanName === '.' || cleanName === '..' || /[/\\]/.test(cleanName) || cleanName.includes('..')) {
      throw createFsError(400, 'ERR_INVALID_FOLDER_NAME', 'Nombre de carpeta inválido.');
    }

    const { resolvedTarget: resolvedParent } = await this._resolveAuthorizedTarget(user, parentPath);
    const newFolderPath = path.join(resolvedParent, cleanName);
    await fsp.mkdir(newFolderPath, { recursive: true });
    const realNewPath = await fsp.realpath(newFolderPath);

    return { name: cleanName, path: realNewPath };
  }
}

export const relicFileExplorer = new RelicFileExplorerService();
