// Simple Domain — Herramientas de Creación de Archivos y Carpetas (SRP, restringidas a allowedPaths)
import fs from 'node:fs/promises';
import path from 'node:path';

export const NO_ALLOWED_PATHS_ERROR =
  'No se ha establecido ninguna carpeta de trabajo. Configura al menos una ruta en Modelos de IA > Instalados > Configuración general.';

export function resolveAllowedPath(rawPath, allowedPaths) {
  if (!Array.isArray(allowedPaths) || allowedPaths.length === 0) {
    return { error: NO_ALLOWED_PATHS_ERROR, code: 'NO_ALLOWED_PATHS' };
  }
  const roots = allowedPaths.map((p) => path.resolve(p));
  const resolved = path.isAbsolute(rawPath) ? path.resolve(rawPath) : path.resolve(roots[0], rawPath);
  const okRoot = roots.some((r) => {
    const rel = path.relative(r, resolved);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });
  return okRoot ? { resolved } : { error: 'Acceso denegado: ruta fuera de las carpetas permitidas.' };
}

export async function writeFileTool(args = {}, { allowedPaths = [] } = {}) {
  const t0 = Date.now();
  const rawPath = String(args.path ?? '').trim();
  const content = String(args.content ?? '');
  if (!rawPath) {
    return { status: 'error', output: 'Se requiere "path" para crear el archivo.', truncated: false, ms: Date.now() - t0 };
  }
  const check = resolveAllowedPath(rawPath, allowedPaths);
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
  const check = resolveAllowedPath(rawPath, allowedPaths);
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
