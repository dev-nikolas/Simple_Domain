// Simple Domain — Sandbox Path Guard (RESOLVE_BENEATH / RESOLVE_NO_SYMLINKS semantics)
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_BLOCKED_SEGMENTS = [
  '.env',
  '.git/hooks',
  '.git/config',
  '.ssh',
  'control_plane/data',
  'secrets',
];

const DEFAULT_BLOCKED_NAMES = [
  /^\.env(?:\..+)?$/i,
  /^id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?$/i,
  /\.(?:pem|key|p12|pfx)$/i,
];

const FORBIDDEN_SYSTEM_PREFIXES = ['/etc/passwd', '/etc/shadow', '/etc/sudoers', '/root/.ssh'];

function isSensitivePath(rawTarget, resolvedTarget, extraBlockedPatterns = []) {
  const normRaw = String(rawTarget || '').replace(/\\/g, '/');
  const normRes = String(resolvedTarget || '').replace(/\\/g, '/');
  const base = path.posix.basename(normRes);

  for (const sys of FORBIDDEN_SYSTEM_PREFIXES) {
    if (normRes === sys || normRes.startsWith(`${sys}/`)) return true;
  }
  for (const seg of DEFAULT_BLOCKED_SEGMENTS) {
    if (
      normRaw.includes(`/${seg}`) || normRaw.startsWith(`${seg}/`) || normRaw === seg
      || normRes.includes(`/${seg}/`) || normRes.endsWith(`/${seg}`)
    ) {
      return true;
    }
  }
  for (const re of DEFAULT_BLOCKED_NAMES) {
    if (re.test(base)) return true;
  }
  for (const pat of extraBlockedPatterns) {
    const clean = String(pat || '').trim();
    if (!clean) continue;
    if (clean.startsWith('*.')) {
      if (base.toLowerCase().endsWith(clean.slice(1).toLowerCase())) return true;
    } else if (normRes.includes(clean) || base === clean) {
      return true;
    }
  }
  return false;
}

function resolveDeepestExisting(absTarget) {
  let cursor = absTarget;
  const suffix = [];
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    suffix.unshift(path.basename(cursor));
    cursor = parent;
  }
  const realBase = fs.existsSync(cursor) ? fs.realpathSync(cursor) : cursor;
  return suffix.length > 0 ? path.join(realBase, ...suffix) : realBase;
}

export function validateSandboxedPath(targetPath, { allowedRoots = [], extraBlockedPatterns = [] } = {}) {
  const raw = String(targetPath || '').trim();
  if (!raw || raw.includes('\0')) {
    return { ok: false, status: 403, code: 'SANDBOX_PATH_VIOLATION', error: 'Ruta vacía o nula bloqueada.' };
  }

  const roots = (Array.isArray(allowedRoots) && allowedRoots.length > 0 ? allowedRoots : [process.cwd()])
    .map((r) => {
      const abs = path.resolve(String(r));
      return fs.existsSync(abs) ? fs.realpathSync(abs) : abs;
    });

  const absCandidate = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(roots[0], raw);

  try {
    if (fs.existsSync(absCandidate) && fs.lstatSync(absCandidate).isSymbolicLink()) {
      const linkDest = fs.realpathSync(absCandidate);
      const inside = roots.some((root) => linkDest === root || linkDest.startsWith(root + path.sep));
      if (!inside) {
        return { ok: false, status: 403, code: 'SANDBOX_PATH_VIOLATION', error: 'Symlink fuera del workspace autorizado.' };
      }
    }

    const resolved = resolveDeepestExisting(absCandidate);
    const insideRoot = roots.some((root) => resolved === root || resolved.startsWith(root + path.sep));
    if (!insideRoot) {
      return { ok: false, status: 403, code: 'SANDBOX_PATH_VIOLATION', error: 'Ruta fuera del workspace autorizado.' };
    }

    if (isSensitivePath(raw, resolved, extraBlockedPatterns)) {
      return { ok: false, status: 403, code: 'SANDBOX_PATH_VIOLATION', error: 'Acceso bloqueado a ruta o secreto sensible.' };
    }

    return { ok: true, resolvedPath: resolved };
  } catch (err) {
    return { ok: false, status: 403, code: 'SANDBOX_PATH_VIOLATION', error: err?.message || 'Error validando ruta.' };
  }
}
