// Simple Domain — Herramientas de GitHub (Clonar repositorios y descargar archivos)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const DEFAULT_REPOS_DIR = '/app/data/repos';
const DEFAULT_DOWNLOADS_DIR = '/app/data/downloads';

function resolveSafeTarget(targetPath, baseDir, fallbackName) {
  const safeBase = path.resolve(baseDir);
  if (!targetPath || !String(targetPath).trim()) {
    return path.resolve(safeBase, fallbackName);
  }
  const candidate = path.isAbsolute(targetPath)
    ? path.resolve(targetPath)
    : path.resolve(safeBase, targetPath);
  return candidate;
}

export async function githubCloneRepoTool(args = {}) {
  const rawUrl = String(args.url || '').trim();
  if (!rawUrl || !/^(https:\/\/|git@)/i.test(rawUrl)) {
    return {
      status: 'error',
      output: 'URL de repositorio inválida. Debe iniciar con https:// o git@.',
    };
  }

  const repoName = path.basename(rawUrl.replace(/\.git$/i, '')) || `repo_${Date.now()}`;
  const destDir = resolveSafeTarget(args.destination, DEFAULT_REPOS_DIR, repoName);

  await fs.mkdir(path.dirname(destDir), { recursive: true });
  const gitArgs = ['clone', '--depth', '1'];
  if (args.branch && String(args.branch).trim()) {
    gitArgs.push('--branch', String(args.branch).trim());
  }
  gitArgs.push(rawUrl, destDir);

  try {
    const { stdout, stderr } = await execFileAsync('git', gitArgs, { timeout: 120000 });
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

export async function githubDownloadFileTool(args = {}) {
  let rawUrl = String(args.url || '').trim();
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    return {
      status: 'error',
      output: 'URL inválida. Debe iniciar con http:// o https://.',
    };
  }

  // Convertir automáticamente enlaces de vista GitHub (/blob/) a raw.githubusercontent.com
  const ghBlob = rawUrl.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
  if (ghBlob) {
    rawUrl = `https://raw.githubusercontent.com/${ghBlob[1]}/${ghBlob[2]}/${ghBlob[3]}`;
  }

  const fileName = path.basename(new URL(rawUrl).pathname) || `download_${Date.now()}`;
  const destFile = resolveSafeTarget(args.destination, DEFAULT_DOWNLOADS_DIR, fileName);

  try {
    const resp = await fetch(rawUrl);
    if (!resp.ok) {
      return {
        status: 'error',
        output: `Error HTTP ${resp.status} al descargar ${rawUrl}`,
      };
    }
    const buf = Buffer.from(await resp.arrayBuffer());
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
      output: `Error al descargar archivo: ${err.message}`,
    };
  }
}
