// Simple Domain — Herramientas de Creación de Archivos y Carpetas (SRP, restringidas a allowedPaths)
import fs from 'node:fs/promises';
import path from 'node:path';
import { isInsideRoot } from '../services/fs/RelicFileExplorerService.mjs';

export const NO_ALLOWED_PATHS_ERROR =
  'No se ha establecido ninguna carpeta de trabajo. Configura al menos una ruta en Modelos de IA > Instalados > Configuración general.';

async function realpathOrResolve(targetPath) {
  const abs = path.resolve(targetPath);
  try {
    return await fs.realpath(abs);
  } catch (err) {
    void err;
    return abs;
  }
}

async function resolveWithExistingAncestor(candidatePath) {
  let current = path.resolve(candidatePath);
  const suffix = [];
  while (true) {
    try {
      const realExisting = await fs.realpath(current);
      return { resolved: suffix.length > 0 ? path.join(realExisting, ...suffix) : realExisting };
    } catch (err) {
      if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') {
        const parent = path.dirname(current);
        if (parent === current) {
          return { error: 'Acceso denegado: ruta fuera de las carpetas permitidas.', code: 'ERR_PATH_FORBIDDEN' };
        }
        suffix.unshift(path.basename(current));
        current = parent;
        continue;
      }
      return { error: `Acceso denegado: ${err?.message || 'error resolviendo ruta'}`, code: 'ERR_PATH_FORBIDDEN' };
    }
  }
}

export async function resolveAllowedPath(rawPath, allowedPaths) {
  if (!Array.isArray(allowedPaths) || allowedPaths.length === 0) {
    return { error: NO_ALLOWED_PATHS_ERROR, code: 'NO_ALLOWED_PATHS' };
  }
  const cleanRoots = allowedPaths.map((p) => String(p || '').trim()).filter(Boolean);
  if (cleanRoots.length === 0) {
    return { error: NO_ALLOWED_PATHS_ERROR, code: 'NO_ALLOWED_PATHS' };
  }
  const roots = await Promise.all(cleanRoots.map((p) => realpathOrResolve(p)));
  const candidate = path.isAbsolute(rawPath) ? path.resolve(rawPath) : path.resolve(roots[0], rawPath);
  const ancestorCheck = await resolveWithExistingAncestor(candidate);
  if (ancestorCheck.error) return ancestorCheck;

  const { resolved } = ancestorCheck;
  const okRoot = roots.some((r) => isInsideRoot(resolved, r));
  return okRoot
    ? { resolved }
    : { error: 'Acceso denegado: ruta fuera de las carpetas permitidas.', code: 'ERR_PATH_FORBIDDEN' };
}

export async function writeFileTool(args = {}, { allowedPaths = [] } = {}) {
  const t0 = Date.now();
  const rawPath = String(args.path ?? '').trim();
  const content = String(args.content ?? '');
  if (!rawPath) {
    return { status: 'error', output: 'Se requiere "path" para crear el archivo.', truncated: false, ms: Date.now() - t0 };
  }
  const check = await resolveAllowedPath(rawPath, allowedPaths);
  if (check.error) {
    return { status: 'error', code: check.code, output: check.error, truncated: false, ms: Date.now() - t0 };
  }
  try {
    await fs.mkdir(path.dirname(check.resolved), { recursive: true });
    await fs.writeFile(check.resolved, content, 'utf8');
    return {
      status: 'done',
      output: `Archivo creado: ${check.resolved} (${Buffer.byteLength(content, 'utf8')} bytes)`,
      truncated: false,
      ms: Date.now() - t0,
    };
  } catch (err) {
    return { status: 'error', output: `Error escribiendo archivo: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}

export async function createFolderTool(args = {}, { allowedPaths = [] } = {}) {
  const t0 = Date.now();
  const rawPath = String(args.path ?? args.name ?? '').trim();
  if (!rawPath) {
    return { status: 'error', output: 'Se requiere "path" para crear la carpeta.', truncated: false, ms: Date.now() - t0 };
  }
  const check = await resolveAllowedPath(rawPath, allowedPaths);
  if (check.error) {
    return { status: 'error', code: check.code, output: check.error, truncated: false, ms: Date.now() - t0 };
  }
  try {
    await fs.mkdir(check.resolved, { recursive: true });
    return {
      status: 'done',
      output: `Carpeta creada: ${check.resolved}`,
      truncated: false,
      ms: Date.now() - t0,
    };
  } catch (err) {
    return { status: 'error', output: `Error creando carpeta: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}
