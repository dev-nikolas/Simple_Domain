// Simple Domain — Herramientas Nombradas y Validadas (sin shell libre)
// Principio de Seguridad: argumentos validados por esquema/regex, sin shell:true, timeout y truncado.

import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { isInsideRoot } from '../services/fs/RelicFileExplorerService.mjs';
import { validateAndGuardHost, tcpLatencyProbe } from './networkGuard.mjs';
import {
  MAX_TOOL_OUTPUT_CHARS,
  TOOL_TIMEOUT_MS,
  APPROVAL_TTL_MS,
  truncateOutput,
  killPid,
} from './networkAdminTools.mjs';

export {
  MAX_TOOL_OUTPUT_CHARS, TOOL_TIMEOUT_MS, APPROVAL_TTL_MS, truncateOutput,
  portScanTool, resolvePortScanApproval, sshTool, resolveSshApproval,
} from './networkAdminTools.mjs';

async function getEffectiveRoots(allowedPaths = []) {
  const custom = Array.isArray(allowedPaths)
    ? allowedPaths.map((p) => String(p || '').trim()).filter(Boolean)
    : [];
  if (custom.length === 0) return [];
  const resolved = [];
  for (const p of custom) {
    try {
      const real = await fs.realpath(path.resolve(p));
      if (!resolved.includes(real)) resolved.push(real);
    } catch (err) {
      void err;
    }
  }
  return resolved;
}

async function resolveInsideRoot(rawPath, allowedPaths = []) {
  const roots = await getEffectiveRoots(allowedPaths);
  if (roots.length === 0) {
    throw new Error('Acceso denegado: no hay carpetas permitidas válidas.');
  }
  const input = String(rawPath ?? '.').trim() || '.';
  const candidate = path.isAbsolute(input) ? path.resolve(input) : path.resolve(roots[0], input);
  const resolved = await fs.realpath(candidate);
  if (!roots.some((root) => isInsideRoot(resolved, root))) {
    throw new Error('Acceso denegado: ruta fuera de las carpetas permitidas.');
  }
  return resolved;
}

export function validatePingArgs(args = {}) {
  const host = String(args.host ?? '').trim();
  const rawCount = args.count === undefined ? 3 : Number(args.count);
  const count = Number.isFinite(rawCount) ? Math.max(1, Math.min(5, Math.trunc(rawCount))) : 3;
  return { host, count };
}

const MAX_READ_FILE_BYTES = 5 * 1024 * 1024;

async function runTcpFallback(targetIp, displayHost, count, { abortSignal, connectFn, t0 }) {
  try {
    const probe = await tcpLatencyProbe(targetIp, {
      count,
      timeoutMs: 3000,
      abortSignal,
      connectFn,
      displayHost,
    });
    const { text, truncated } = truncateOutput(probe.output);
    return {
      status: probe.status,
      output: text,
      truncated,
      ms: Date.now() - t0,
      command: `tcp-ping ${displayHost}`,
    };
  } catch (err) {
    return { status: 'error', code: err.code, statusCode: err.statusCode, output: err.message, truncated: false, ms: Date.now() - t0 };
  }
}

export async function pingTool(
  args = {},
  { abortSignal = null, isAdmin = false, spawnFn = spawn, connectFn, lookupFn } = {}
) {
  const t0 = Date.now();
  const { host: rawHost, count } = validatePingArgs(args);

  let guarded;
  try {
    guarded = await validateAndGuardHost(rawHost, { isAdmin, lookupFn });
  } catch (err) {
    return { status: 'error', code: err.code, statusCode: err.statusCode, output: err.message, truncated: false, ms: Date.now() - t0 };
  }

  const displayHost = guarded.host;
  const target = guarded.addresses[0] || (isAdmin ? guarded.host : '');
  if (!target) {
    return {
      status: 'error',
      code: 'ERR_SSRF_BLOCKED',
      statusCode: 403,
      output: `No se pudo resolver una IP válida para ${displayHost}.`,
      truncated: false,
      ms: Date.now() - t0,
    };
  }
  const pingArgs = process.platform === 'win32'
    ? ['-n', String(count), target]
    : ['-c', String(count), '--', target];
  console.info(`[ToolExec] spawn ping ${pingArgs.join(' ')}`);

  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;

    const cleanup = (timer, onAbort) => {
      clearTimeout(timer);
      if (abortSignal) abortSignal.removeEventListener('abort', onAbort);
    };

    let child;
    try {
      child = spawnFn('ping', pingArgs, { shell: false, windowsHide: true });
    } catch (err) {
      if (err?.code === 'ENOENT' || err?.code === 'EPERM') {
        resolve(runTcpFallback(target, displayHost, count, { abortSignal, connectFn, t0 }));
        return;
      }
      resolve({ status: 'error', output: err.message, truncated: false, ms: Date.now() - t0 });
      return;
    }

    const finish = (status, extraErr = '') => {
      if (settled) return;
      settled = true;
      cleanup(timer, onAbort);
      const raw = [stdout.trim(), stderr.trim(), extraErr].filter(Boolean).join('\n') || '(sin salida)';
      const { text, truncated } = truncateOutput(raw);
      resolve({
        status,
        output: text,
        truncated,
        ms: Date.now() - t0,
        command: `ping ${pingArgs.join(' ')}`,
      });
    };

    const onAbort = () => {
      killPid(child.pid);
      finish('error', 'Ping cancelado por el usuario.');
    };

    if (abortSignal) {
      if (abortSignal.aborted) {
        killPid(child.pid);
        finish('error', 'Ping cancelado por el usuario.');
        return;
      }
      abortSignal.addEventListener('abort', onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      killPid(child.pid);
      finish('error', `Timeout excedido (${TOOL_TIMEOUT_MS / 1000}s).`);
    }, TOOL_TIMEOUT_MS);

    child.stdout?.on('data', (d) => {
      if (stdout.length < MAX_TOOL_OUTPUT_CHARS * 2) stdout += d.toString('utf8');
    });
    child.stderr?.on('data', (d) => {
      if (stderr.length < MAX_TOOL_OUTPUT_CHARS * 2) stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      if (settled) return;
      if (err?.code === 'ENOENT' || err?.code === 'EPERM') {
        settled = true;
        cleanup(timer, onAbort);
        resolve(runTcpFallback(target, displayHost, count, { abortSignal, connectFn, t0 }));
        return;
      }
      finish('error', err.message);
    });
    child.on('close', (code) => finish(code === 0 ? 'done' : 'error'));
  });
}

const NO_ALLOWED_PATHS_MSG =
  'No se ha establecido ninguna carpeta de trabajo para este modelo. Configura al menos una ruta en Modelos de IA > Instalados > Configurar.';

export async function lsTool(args = {}, { allowedPaths = [], requireAllowedPaths = false } = {}) {
  const t0 = Date.now();
  if (!Array.isArray(allowedPaths) || allowedPaths.length === 0) {
    return { status: 'error', code: 'NO_ALLOWED_PATHS', output: NO_ALLOWED_PATHS_MSG, truncated: false, ms: Date.now() - t0 };
  }
  try {
    const target = await resolveInsideRoot(args.path ?? '.', allowedPaths);
    const entries = await fs.readdir(target, { withFileTypes: true });
    const rows = entries
      .slice(0, 200)
      .map((e) => `| ${e.name.replace(/\|/g, '\\|')} | ${e.isDirectory() ? 'Carpeta' : 'Archivo'} |`);
    const extra = entries.length > 200 ? `\n\n_... (${entries.length - 200} elementos adicionales)_` : '';
    const formatted = rows.length > 0
      ? `| Nombre | Tipo |\n| --- | --- |\n${rows.join('\n')}${extra}`
      : '(directorio vacío)';
    const { text, truncated } = truncateOutput(formatted);
    return { status: 'done', output: text, truncated, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 'error', output: `Error listando directorio: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}

export async function readFileTool(args = {}, { allowedPaths = [], requireAllowedPaths = false } = {}) {
  const t0 = Date.now();
  if (!Array.isArray(allowedPaths) || allowedPaths.length === 0) {
    return { status: 'error', code: 'NO_ALLOWED_PATHS', output: NO_ALLOWED_PATHS_MSG, truncated: false, ms: Date.now() - t0 };
  }
  try {
    if (!args.path || typeof args.path !== 'string') {
      throw new Error('Parámetro "path" requerido.');
    }
    const target = await resolveInsideRoot(args.path, allowedPaths);
    const stat = await fs.stat(target);
    if (!stat.isFile()) {
      throw new Error('La ruta no es un archivo regular.');
    }
    if (stat.size > MAX_READ_FILE_BYTES) {
      throw new Error(`El archivo excede el tamaño máximo permitido (${MAX_READ_FILE_BYTES} bytes).`);
    }
    const content = await fs.readFile(target, 'utf-8');
    const { text, truncated } = truncateOutput(content);
    return { status: 'done', output: text, truncated, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 'error', output: `Error leyendo archivo: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'appdata', '$recycle.bin', 'windows', 'programdata', '__pycache__', '.venv']);

export async function findPathTool(args = {}, { allowedPaths = [], requireAllowedPaths = false } = {}) {
  const t0 = Date.now();
  if (!Array.isArray(allowedPaths) || allowedPaths.length === 0) {
    return { status: 'error', code: 'NO_ALLOWED_PATHS', output: NO_ALLOWED_PATHS_MSG, truncated: false, ms: Date.now() - t0 };
  }
  try {
    const query = String(args.name ?? args.query ?? '').trim().toLowerCase();
    if (!query) throw new Error('Parámetro "name" requerido.');

    const custom = await getEffectiveRoots(allowedPaths);
    if (custom.length === 0) {
      return { status: 'error', code: 'NO_ALLOWED_PATHS', output: NO_ALLOWED_PATHS_MSG, truncated: false, ms: Date.now() - t0 };
    }

    const matches = [];
    const maxDepth = 3;
    const maxMatches = 20;

    async function walk(dir, depth) {
      if (depth > maxDepth || matches.length >= maxMatches) return;
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (matches.length >= maxMatches) break;
        const full = path.join(dir, entry.name);
        const lower = entry.name.toLowerCase();
        if (lower.includes(query)) {
          matches.push({ path: full, isDir: entry.isDirectory() });
        }
        if (entry.isDirectory() && !SKIP_DIRS.has(lower) && depth < maxDepth) {
          await walk(full, depth + 1);
        }
      }
    }

    for (const root of custom) {
      if (path.basename(root).toLowerCase().includes(query)) {
        matches.push({ path: root, isDir: true });
      }
      await walk(root, 0);
    }

    if (matches.length === 0) {
      return {
        status: 'done',
        output: `No se encontró "${args.name ?? args.query}" en: ${custom.join(', ')}`,
        truncated: false,
        ms: Date.now() - t0,
      };
    }

    const firstDir = matches.find((m) => m.isDir)?.path || path.dirname(matches[0].path);
    const lines = [
      `Coincidencias para "${args.name ?? args.query}":`,
      ...matches.map((m) => `${m.isDir ? '[dir] ' : '[file]'} ${m.path}`),
      `\nComando para entrar en terminal:\ncd "${firstDir}"`,
    ];
    const { text, truncated } = truncateOutput(lines.join('\n'));
    return { status: 'done', output: text, truncated, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 'error', output: `Error en find_path: ${err.message}`, truncated: false, ms: Date.now() - t0 };
  }
}
