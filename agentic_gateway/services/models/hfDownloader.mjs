// Simple Domain — Descargador Nativo en Node.js (HF API + HTTP Range .part + git clone externo)
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { detectGitLfsPointer } from './stagingInspector.mjs';
import { resolveHfToken } from './hfConfigService.mjs';

export function parseModelSourceInput(rawInput, defaultHfOrigin = 'https://huggingface.co') {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    const err = new Error('Debes indicar un identificador de Hugging Face (ej. Qwen/Qwen2.5-1.5B-Instruct) o URL de repositorio.');
    err.code = 'ERR_EMPTY_SOURCE';
    throw err;
  }

  // Quitar prefijo opcional "git clone " y flags simples
  const noGitClone = trimmed.replace(/^git\s+clone\s+(?:--depth[=\s]+\d+\s+)?/i, '').trim().replace(/^["']|["']$/g, '');

  // Caso 1: URL hacia huggingface.co (o mirror/mock configurado)
  const hfUrlMatch = noGitClone.match(/^https?:\/\/([^/]+)\/([^/]+\/[^/#?]+?)(?:\.git)?(?:\/(?:tree|resolve|blob)\/([^/#?]+))?\/?$/i);
  if (hfUrlMatch) {
    const host = hfUrlMatch[1].toLowerCase();
    const repoId = hfUrlMatch[2];
    const rev = hfUrlMatch[3] || 'main';
    const customOrigin = new URL(defaultHfOrigin).host.toLowerCase();
    if (host.includes('huggingface.co') || host.includes('hf.co') || host === customOrigin) {
      return {
        mode: 'hf',
        repoId,
        revision: rev,
        origin: `${new URL(noGitClone).protocol}//${hfUrlMatch[1]}`,
      };
    }
    return { mode: 'git', gitUrl: noGitClone, displayName: repoId };
  }

  // Caso 2: Cualquier otra URL git (GitHub, GitLab, Gitea, etc.)
  if (/^(https?:\/\/|git@)/i.test(noGitClone)) {
    return { mode: 'git', gitUrl: noGitClone, displayName: noGitClone.split('/').pop()?.replace(/\.git$/i, '') || 'custom-git' };
  }

  // Caso 3: Identificador directo org/repo
  if (/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(noGitClone)) {
    return { mode: 'hf', repoId: noGitClone, revision: 'main', origin: defaultHfOrigin.replace(/\/+$/, '') };
  }

  const err = new Error(`Formato de origen inválido: "${trimmed}". Usa "Organizacion/Modelo" o un enlace HTTPS/git clone.`);
  err.code = 'ERR_INVALID_SOURCE';
  throw err;
}

function selectEssentialRepoFiles(treeEntries) {
  const files = treeEntries.filter((e) => e.type === 'file' && typeof e.path === 'string');
  const hasSafetensors = files.some((f) => f.path.toLowerCase().endsWith('.safetensors'));
  const hasGguf = files.some((f) => f.path.toLowerCase().endsWith('.gguf'));

  return files.filter((f) => {
    const base = path.posix.basename(f.path).toLowerCase();
    if (f.path.includes('/') && !f.path.startsWith('tokenizer')) return false;
    if (
      base === 'config.json' ||
      base === 'generation_config.json' ||
      base === 'tokenizer.json' ||
      base === 'tokenizer.model' ||
      base === 'tokenizer_config.json' ||
      base === 'special_tokens_map.json' ||
      base === 'vocab.json' ||
      base === 'merges.txt' ||
      base === 'model.safetensors.index.json' ||
      base.endsWith('.relic')
    ) {
      return true;
    }
    if (hasSafetensors && base.endsWith('.safetensors')) return true;
    if (!hasSafetensors && hasGguf && base.endsWith('.gguf')) return true;
    if (!hasSafetensors && !hasGguf && base.startsWith('pytorch_model') && (base.endsWith('.bin') || base.endsWith('.bin.index.json'))) {
      return true;
    }
    return false;
  });
}

export async function verifyAvailableDiskSpace(targetDir, requiredBytes, statfsFn = fsp.statfs) {
  await fsp.mkdir(targetDir, { recursive: true });
  const stats = await statfsFn(targetDir);
  const freeBytes = Number(stats.bavail) * Number(stats.bsize);
  const neededBytes = Math.ceil(requiredBytes * 1.1) + 256 * 1024 * 1024;
  if (freeBytes < neededBytes) {
    const reqGB = (neededBytes / 1024 ** 3).toFixed(2);
    const availGB = (freeBytes / 1024 ** 3).toFixed(2);
    const err = new Error(
      `Espacio en disco insuficiente: se requieren ${reqGB} GB libres (incluyendo margen de seguridad), pero solo hay ${availGB} GB disponibles.`
    );
    err.code = 'ERR_DISK_SPACE';
    err.httpStatus = 507;
    throw err;
  }
  return freeBytes;
}

export async function downloadModelToStaging({
  source,
  stagingDir,
  abortSignal,
  onProgress,
  fetchImpl = globalThis.fetch,
  statfsFn = fsp.statfs,
  defaultHfOrigin = 'https://huggingface.co',
  hfToken = '',
}) {
  const parsed = parseModelSourceInput(source, defaultHfOrigin);
  await fsp.mkdir(stagingDir, { recursive: true });

  if (parsed.mode === 'git') {
    return cloneExternalGitRepo({ gitUrl: parsed.gitUrl, stagingDir, abortSignal, onProgress, statfsFn });
  }

  const { repoId, revision, origin } = parsed;
  const resolvedToken = resolveHfToken(hfToken);
  const authHeaders = resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {};
  onProgress?.({ pct: 2, stage: 'manifest', detail: `Consultando árbol de archivos de ${repoId}...`, bytesDownloaded: 0, totalBytes: 0 });

  const treeUrl = `${origin}/api/models/${repoId}/tree/${encodeURIComponent(revision)}?recursive=true`;
  const treeRes = await fetchImpl(treeUrl, { headers: authHeaders, signal: abortSignal });
  if (!treeRes.ok) {
    const err = new Error(
      treeRes.status === 401 || treeRes.status === 403
        ? `El repositorio "${repoId}" requiere autenticación o aceptación de licencia en Hugging Face (HTTP ${treeRes.status}). Define HF_TOKEN si tienes acceso.`
        : treeRes.status === 404
          ? `No se encontró el repositorio "${repoId}" en Hugging Face (HTTP 404). Verifica el nombre exacto.`
          : `Error consultando Hugging Face API (HTTP ${treeRes.status}).`
    );
    err.code = treeRes.status === 404 ? 'ERR_REPO_NOT_FOUND' : 'ERR_HF_API';
    throw err;
  }

  const rawTree = await treeRes.json();
  const selected = selectEssentialRepoFiles(Array.isArray(rawTree) ? rawTree : []);
  if (selected.length === 0) {
    const err = new Error(`El repositorio "${repoId}" no contiene archivos Safetensors, PyTorch .bin, .gguf ni .relic compatibles.`);
    err.code = 'ERR_NO_COMPATIBLE_WEIGHTS';
    throw err;
  }

  const plan = [];
  let totalBytes = 0;
  let alreadyBytes = 0;

  for (const item of selected) {
    const expectedSize = Number(item.lfs?.size ?? item.size ?? 0);
    const destPath = path.join(stagingDir, ...item.path.split('/'));
    const partPath = `${destPath}.part`;
    let existingOffset = 0;
    let done = false;

    try {
      const doneStat = await fsp.stat(destPath);
      if (doneStat.isFile() && (expectedSize === 0 || doneStat.size === expectedSize)) {
        done = true;
        existingOffset = doneStat.size;
      }
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[hfDownloader] stat dest error:', err.message);
    }

    if (!done) {
      try {
        const partStat = await fsp.stat(partPath);
        if (partStat.isFile() && partStat.size > 0) {
          if (expectedSize > 0 && partStat.size > expectedSize) {
            await fsp.unlink(partPath);
          } else {
            existingOffset = partStat.size;
          }
        }
      } catch (err) {
        if (err.code !== 'ENOENT') console.warn('[hfDownloader] stat part error:', err.message);
      }
    }

    totalBytes += expectedSize;
    alreadyBytes += existingOffset;
    plan.push({ relPath: item.path, expectedSize, destPath, partPath, existingOffset, done });
  }

  const remainingBytes = Math.max(0, totalBytes - alreadyBytes);
  await verifyAvailableDiskSpace(stagingDir, remainingBytes, statfsFn);

  await fsp.writeFile(
    path.join(stagingDir, '.relic_staging.json'),
    JSON.stringify({ source, repoId, expectedTotalBytes: totalBytes, updatedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );

  let downloadedBytes = alreadyBytes;
  const startedAt = Date.now();
  let sessionBytes = 0;

  for (let idx = 0; idx < plan.length; idx++) {
    const fileItem = plan[idx];
    if (fileItem.done) continue;
    if (abortSignal?.aborted) {
      const abortErr = new Error('Descarga pausada/cancelada por el usuario. Los archivos .part se conservaron para reanudar.');
      abortErr.code = 'ERR_CANCELLED';
      throw abortErr;
    }

    await fsp.mkdir(path.dirname(fileItem.destPath), { recursive: true });

    if (fileItem.expectedSize > 0 && fileItem.existingOffset === fileItem.expectedSize) {
      await fsp.rename(fileItem.partPath, fileItem.destPath);
      continue;
    }

    const reqHeaders = { ...authHeaders };
    if (fileItem.existingOffset > 0) {
      reqHeaders.Range = `bytes=${fileItem.existingOffset}-`;
    }

    const encodedPath = fileItem.relPath.split('/').map(encodeURIComponent).join('/');
    const fileUrl = `${origin}/${repoId}/resolve/${encodeURIComponent(revision)}/${encodedPath}`;
    const res = await fetchImpl(fileUrl, { headers: reqHeaders, redirect: 'follow', signal: abortSignal });

    if (res.status === 416 && fileItem.existingOffset > 0) {
      await fsp.rename(fileItem.partPath, fileItem.destPath);
      continue;
    }
    if (!res.ok || !res.body) {
      const err = new Error(`Fallo descargando "${fileItem.relPath}" (HTTP ${res.status}).`);
      err.code = 'ERR_DOWNLOAD_HTTP';
      throw err;
    }

    // Si pedimos Range y el CDN tras 302 respondió 206 Partial Content, hacemos append; si respondió 200 OK, reiniciamos ese archivo
    const isPartialAppend = fileItem.existingOffset > 0 && res.status === 206;
    if (fileItem.existingOffset > 0 && !isPartialAppend) {
      downloadedBytes = Math.max(0, downloadedBytes - fileItem.existingOffset);
      fileItem.existingOffset = 0;
    }

    const fileStream = fs.createWriteStream(fileItem.partPath, { flags: isPartialAppend ? 'a' : 'w' });
    const reader = res.body.getReader();
    let lastReportMs = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          const ok = fileStream.write(value);
          if (!ok) {
            await new Promise((resolve, reject) => {
              fileStream.once('drain', resolve);
              fileStream.once('error', reject);
            });
          }
          downloadedBytes += value.byteLength;
          sessionBytes += value.byteLength;

          const now = Date.now();
          if (now - lastReportMs >= 180) {
            lastReportMs = now;
            const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
            const speedMBps = Math.round(((sessionBytes / (1024 * 1024)) / elapsedSec) * 10) / 10;
            const pct = totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 50;
            onProgress?.({
              pct,
              stage: 'downloading',
              currentFile: fileItem.relPath,
              fileIndex: idx + 1,
              fileCount: plan.length,
              bytesDownloaded: downloadedBytes,
              totalBytes,
              speedMBps,
              resumedFromPartial: isPartialAppend,
              detail: `Descargando ${fileItem.relPath} (${speedMBps} MB/s)...`,
            });
          }
        }
      }
    } finally {
      await new Promise((resolve) => fileStream.end(resolve));
    }

    const finalStat = await fsp.stat(fileItem.partPath);
    if (fileItem.expectedSize > 0 && finalStat.size !== fileItem.expectedSize) {
      const err = new Error(
        `Tamaño incompleto en "${fileItem.relPath}": recibidos ${finalStat.size} bytes de ${fileItem.expectedSize}. Puedes reanudar la descarga.`
      );
      err.code = 'ERR_PARTIAL_TRANSFER';
      throw err;
    }
    await fsp.rename(fileItem.partPath, fileItem.destPath);
  }

  onProgress?.({
    pct: 100,
    stage: 'downloaded',
    bytesDownloaded: totalBytes,
    totalBytes,
    detail: `Paso 1 completado: ${repoId} descargado en la carpeta source/ del modelo. Listo para convertir a .relic.`,
  });

  return { repoId, totalBytes, filesCount: plan.length };
}

async function cloneExternalGitRepo({ gitUrl, stagingDir, abortSignal, onProgress, statfsFn }) {
  await verifyAvailableDiskSpace(stagingDir, 1024 * 1024 * 1024, statfsFn);
  onProgress?.({ pct: 5, stage: 'git_probe', detail: `Verificando acceso al repositorio Git: ${gitUrl}...` });

  // Verificación rápida con git ls-remote para detectar 404 / privado antes de clonar
  await new Promise((resolve, reject) => {
    const probe = spawn('git', ['ls-remote', '--exit-code', gitUrl], {
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    const timer = setTimeout(() => {
      probe.kill('SIGTERM');
      const err = new Error(`Tiempo de espera agotado consultando el repositorio "${gitUrl}".`);
      err.code = 'ERR_GIT_REPO_UNREACHABLE';
      reject(err);
    }, 8000);
    let errOut = '';
    probe.stderr.on('data', (c) => { errOut = (errOut + c.toString('utf8')).slice(-400); });
    probe.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 || code === 2) resolve();
      else {
        const err = new Error(
          `No se pudo acceder al repositorio "${gitUrl}". Verifica que exista, sea público y tengas conexión. (${errOut.trim()})`
        );
        err.code = 'ERR_GIT_REPO_UNREACHABLE';
        reject(err);
      }
    });
    probe.on('error', (err) => {
      clearTimeout(timer);
      err.code = 'ERR_GIT_NOT_INSTALLED';
      reject(err);
    });
  });

  onProgress?.({ pct: 15, stage: 'git_clone', detail: `Ejecutando git clone superficial desde ${gitUrl}...` });

  // Si la carpeta ya tiene archivos previos fallidos, limpiarla antes de git clone
  const entries = await fsp.readdir(stagingDir);
  for (const e of entries) {
    await fsp.rm(path.join(stagingDir, e), { recursive: true, force: true });
  }

  await new Promise((resolve, reject) => {
    const proc = spawn('git', ['clone', '--progress', '--depth', '1', gitUrl, stagingDir], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    const onAbort = () => {
      proc.kill('SIGTERM');
      const err = new Error('Clonado Git cancelado por el usuario.');
      err.code = 'ERR_CANCELLED';
      reject(err);
    };
    abortSignal?.addEventListener('abort', onAbort, { once: true });

    let stderrTail = '';
    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      stderrTail = (stderrTail + text).slice(-600);
      const m = text.match(/(Receiving objects|Resolving deltas):\s+(\d+)%/i);
      if (m) {
        const rawPct = parseInt(m[2], 10);
        const mappedPct = m[1].toLowerCase().includes('receiving') ? 15 + Math.round(rawPct * 0.65) : 80 + Math.round(rawPct * 0.15);
        onProgress?.({ pct: mappedPct, stage: 'git_clone', detail: `${m[1]}: ${rawPct}%`, logLine: text.trim() });
      }
    });
    proc.on('error', (err) => {
      abortSignal?.removeEventListener('abort', onAbort);
      reject(err);
    });
    proc.on('close', (code) => {
      abortSignal?.removeEventListener('abort', onAbort);
      if (code === 0) resolve();
      else {
        const err = new Error(`git clone falló (código ${code}): ${stderrTail.trim()}`);
        err.code = 'ERR_GIT_CLONE_FAILED';
        reject(err);
      }
    });
  });

  // Verificar que los pesos no hayan quedado como punteros Git LFS vacíos y que existan pesos convertibles
  const clonedEntries = await fsp.readdir(stagingDir, { withFileTypes: true });
  let hasWeightFiles = false;
  for (const entry of clonedEntries) {
    if (entry.name === '.git') continue;
    if (entry.isFile() && /\.(safetensors|bin|gguf|relic)$/i.test(entry.name)) {
      hasWeightFiles = true;
      if (await detectGitLfsPointer(path.join(stagingDir, entry.name))) {
        const err = new Error(
          `El repositorio clonado contiene punteros Git LFS sin descargar (${entry.name}). Si es de Hugging Face, usa su enlace directo o ID para descarga binaria nativa.`
        );
        err.code = 'ERR_GIT_LFS_POINTER';
        throw err;
      }
    }
  }

  if (!hasWeightFiles) {
    const err = new Error(
      `El repositorio "${gitUrl}" se clonó pero no contiene archivos de pesos (.safetensors, .bin, .gguf o .relic). Los repositorios de GitHub suelen alojar solo código fuente; usa el enlace de Hugging Face del modelo.`
    );
    err.code = 'ERR_GITHUB_NO_WEIGHTS';
    throw err;
  }

  await fsp.writeFile(
    path.join(stagingDir, '.relic_staging.json'),
    JSON.stringify({ source: gitUrl, updatedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );

  onProgress?.({ pct: 100, stage: 'downloaded', detail: 'Repositorio clonado y verificado. Listo para iniciar conversión.' });
  return { repoId: gitUrl, totalBytes: 0, filesCount: clonedEntries.length };
}
