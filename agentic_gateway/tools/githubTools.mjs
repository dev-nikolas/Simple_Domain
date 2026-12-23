// Simple Domain — Herramientas de GitHub (Clonar repositorios y descargar archivos)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isInsideRoot } from '../services/fs/RelicFileExplorerService.mjs';
import { validateAndGuardHost } from './networkGuard.mjs';

const execFileAsync = promisify(execFile);
const DEFAULT_REPOS_DIR = '/app/data/repos';
const DEFAULT_DOWNLOADS_DIR = '/app/data/downloads';
const BRANCH_RE = /^[a-zA-Z0-9._/-]{1,128}$/;
const DEFAULT_MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024;
const DEFAULT_DOWNLOAD_TIMEOUT_MS = 15000;
const DEFAULT_CLONE_TIMEOUT_MS = 60000;
const MAX_REDIRECTS = 3;
const SENSITIVE_SEGMENTS = new Set(['.env', '.ssh', '.git']);
const SENSITIVE_NAME_RE = /^(?:\.env(?:\..+)?|id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?)$|\.(?:pem|key|p12|pfx)$/i;

async function resolveWithExistingAncestor(absTarget) {
  let current = path.resolve(absTarget);
  const suffix = [];
  while (true) {
    try {
      const realExisting = await fs.realpath(current);
      return suffix.length > 0 ? path.join(realExisting, ...suffix) : realExisting;
    } catch (err) {
      if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') {
        const parent = path.dirname(current);
        if (parent === current) {
          throw new Error('No se pudo resolver la ruta destino dentro del sandbox.');
        }
        const seg = path.basename(current);
        if (seg === '..') {
          throw new Error('Traversal no permitido en destino.');
        }
        suffix.unshift(seg);
        current = parent;
        continue;
      }
      throw err;
    }
  }
}

async function resolveSafeTarget(targetPath, baseDir, fallbackName) {
  const safeBase = await resolveWithExistingAncestor(path.resolve(baseDir));
  const raw = targetPath !== undefined && targetPath !== null ? String(targetPath).trim() : '';
  if (raw.includes('\0')) {
    throw new Error('Ruta destino inválida.');
  }
  const safeFallback = path.basename(String(fallbackName || `item_${Date.now()}`)) || `item_${Date.now()}`;
  const candidate = !raw
    ? path.resolve(safeBase, safeFallback)
    : (path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(safeBase, raw));
  const resolved = await resolveWithExistingAncestor(candidate);
  if (!isInsideRoot(resolved, safeBase)) {
    throw new Error('Acceso denegado: ruta destino fuera del sandbox permitido.');
  }
  const parts = resolved.replace(/\\/g, '/').split('/').filter(Boolean);
  const baseName = parts[parts.length - 1] || '';
  if (parts.some((p) => SENSITIVE_SEGMENTS.has(p.toLowerCase())) || SENSITIVE_NAME_RE.test(baseName)) {
    throw new Error('Acceso denegado: destino sensible no permitido.');
  }
  return resolved;
}

function normalizeHostnameForGuard(parsedUrl) {
  return String(parsedUrl.hostname || '').replace(/^\[|\]$/g, '');
}

async function readStreamWithLimit(resp, maxBytes) {
  const lenHeader = resp.headers?.get?.('content-length');
  if (lenHeader && Number.isFinite(Number(lenHeader)) && Number(lenHeader) > maxBytes) {
    await resp.body?.cancel?.().catch(() => {});
    throw new Error(`El archivo excede el tamaño máximo permitido (${maxBytes} bytes).`);
  }
  if (!resp.body || typeof resp.body.getReader !== 'function') {
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length > maxBytes) {
      throw new Error(`El archivo excede el tamaño máximo permitido (${maxBytes} bytes).`);
    }
    return buf;
  }
  const reader = resp.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      total += chunk.length;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`El archivo excede el tamaño máximo permitido (${maxBytes} bytes).`);
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock?.();
  }
  return Buffer.concat(chunks, total);
}

export async function githubCloneRepoTool(
  args = {},
  {
    reposDir = DEFAULT_REPOS_DIR,
    execFileFn = execFileAsync,
    lookupFn,
    isAdmin = false,
    timeoutMs = DEFAULT_CLONE_TIMEOUT_MS,
  } = {}
) {
  const rawUrl = String(args.url || '').trim();
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      status: 'error',
      output: 'URL de repositorio inválida. Debe ser una URL https:// válida.',
    };
  }
  if (parsedUrl.protocol !== 'https:') {
    return {
      status: 'error',
      output: 'URL de repositorio inválida. Solo se permite el protocolo https://.',
    };
  }

  try {
    await validateAndGuardHost(normalizeHostnameForGuard(parsedUrl), { isAdmin, lookupFn });
  } catch (err) {
    return { status: 'error', code: err.code, statusCode: err.statusCode, output: err.message };
  }

  const branch = args.branch !== undefined && args.branch !== null ? String(args.branch).trim() : '';
  if (branch && (!BRANCH_RE.test(branch) || branch.startsWith('-') || branch.includes('..'))) {
    return {
      status: 'error',
      output: 'Nombre de rama inválido.',
    };
  }

  const repoName = path.basename(parsedUrl.pathname.replace(/\.git$/i, '')) || `repo_${Date.now()}`;
  let destDir;
  try {
    destDir = await resolveSafeTarget(args.destination, reposDir, repoName);
  } catch (err) {
    return { status: 'error', code: 'ERR_PATH_FORBIDDEN', output: err.message };
  }

  await fs.mkdir(path.dirname(destDir), { recursive: true });
  const gitArgs = ['clone', '--depth', '1'];
  if (branch) {
    gitArgs.push('--branch', branch);
  }
  gitArgs.push('--', rawUrl, destDir);

  try {
    const { stdout, stderr } = await execFileFn('git', gitArgs, {
      timeout: timeoutMs,
      env: { ...process.env, GIT_ALLOW_PROTOCOL: 'https' },
    });
    return {
      status: 'ok',
      output: `Repositorio clonado en: ${destDir}\n${stdout || ''}${stderr || ''}`.trim(),
      path: destDir,
    };
  } catch (err) {
    return {
      status: 'error',
      output: `Error al clonar repositorio: ${err.stderr || err.message}`,
    };
  }
}

export async function githubDownloadFileTool(
  args = {},
  {
    downloadsDir = DEFAULT_DOWNLOADS_DIR,
    fetchFn = globalThis.fetch,
    lookupFn,
    isAdmin = false,
    maxBytes = DEFAULT_MAX_DOWNLOAD_BYTES,
    timeoutMs = DEFAULT_DOWNLOAD_TIMEOUT_MS,
  } = {}
) {
  let rawUrl = String(args.url || '').trim();
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      status: 'error',
      output: 'URL inválida. Debe iniciar con http:// o https://.',
    };
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return {
      status: 'error',
      output: 'URL inválida. Solo se permiten protocolos http:// o https://.',
    };
  }

  // Convertir automáticamente enlaces de vista GitHub (/blob/) a raw.githubusercontent.com
  const ghBlob = rawUrl.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
  if (ghBlob) {
    rawUrl = `https://raw.githubusercontent.com/${ghBlob[1]}/${ghBlob[2]}/${ghBlob[3]}`;
    parsedUrl = new URL(rawUrl);
  }

  const fileName = path.basename(parsedUrl.pathname) || `download_${Date.now()}`;
  let destFile;
  try {
    destFile = await resolveSafeTarget(args.destination, downloadsDir, fileName);
  } catch (err) {
    return { status: 'error', code: 'ERR_PATH_FORBIDDEN', output: err.message };
  }

  try {
    let currentUrl = parsedUrl;
    let resp = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (currentUrl.protocol !== 'http:' && currentUrl.protocol !== 'https:') {
        return { status: 'error', code: 'ERR_SSRF_BLOCKED', output: 'Protocolo de redirección no permitido.' };
      }
      await validateAndGuardHost(normalizeHostnameForGuard(currentUrl), { isAdmin, lookupFn });
      resp = await fetchFn(currentUrl.toString(), {
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (resp.status >= 300 && resp.status < 400) {
        if (hop === MAX_REDIRECTS) {
          return { status: 'error', output: 'Demasiadas redirecciones al descargar archivo.' };
        }
        const location = resp.headers?.get?.('location');
        if (!location) {
          return { status: 'error', output: `Redirección HTTP ${resp.status} sin cabecera Location.` };
        }
        currentUrl = new URL(location, currentUrl);
        continue;
      }
      break;
    }

    if (!resp || !resp.ok) {
      return {
        status: 'error',
        output: `Error HTTP ${resp?.status ?? 'desconocido'} al descargar ${currentUrl.toString()}`,
      };
    }

    const buf = await readStreamWithLimit(resp, maxBytes);
    await fs.mkdir(path.dirname(destFile), { recursive: true });
    await fs.writeFile(destFile, buf);
    return {
      status: 'ok',
      output: `Archivo descargado (${buf.length} bytes) en: ${destFile}`,
      path: destFile,
      bytes: buf.length,
    };
  } catch (err) {
    return {
      status: 'error',
      code: err.code,
      statusCode: err.statusCode,
      output: `Error al descargar archivo: ${err.message}`,
    };
  }
}
