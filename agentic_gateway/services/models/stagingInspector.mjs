// Simple Domain — Inspector de Carpeta Staging (Paso 1 Descargado -> Listo para Paso 2 Conversión)
import fs from 'node:fs/promises';
import path from 'node:path';

export async function detectGitLfsPointer(filePath) {
  let fh = null;
  try {
    const st = await fs.stat(filePath);
    if (!st.isFile() || st.size === 0 || st.size > 1024) return false;
    fh = await fs.open(filePath, 'r');
    const buf = Buffer.alloc(Math.min(st.size, 128));
    await fh.read(buf, 0, buf.length, 0);
    return buf.toString('utf8').includes('git-lfs.github.com/spec');
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('[stagingInspector] Error leyendo archivo:', err.message);
    return false;
  } finally {
    if (fh) await fh.close();
  }
}

/** Ruta canónica de las fuentes descargadas de un modelo: models/<slug>/source */
export function sourceDirForModel(modelsRootDir, slug) {
  return path.join(modelsRootDir, String(slug), 'source');
}

export async function inspectStagingFolder(folderPath, slugHint = null) {
  const base = path.basename(folderPath);
  const slug = slugHint || (base.toLowerCase() === 'source' ? path.basename(path.dirname(folderPath)) : base);
  let entries = [];
  try {
    entries = await fs.readdir(folderPath, { withFileTypes: true });
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('[stagingInspector] Error abriendo carpeta:', err.message);
    return null;
  }

  let totalBytes = 0;
  let partBytes = 0;
  const partFiles = [];
  const safetensorsFiles = [];
  const pytorchFiles = [];
  const ggufFiles = [];
  const relicFiles = [];
  const lfsPointerFiles = [];
  let hasConfigJson = false;
  let hasTokenizer = false;

  async function scanRec(dir) {
    const subEntries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of subEntries) {
      if (e.name === '.git') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        await scanRec(full);
        continue;
      }
      if (!e.isFile()) continue;
      const st = await fs.stat(full);
      totalBytes += st.size;

      const lower = e.name.toLowerCase();
      if (lower.endsWith('.part')) {
        partFiles.push(e.name);
        partBytes += st.size;
        continue;
      }
      if (lower === 'config.json') hasConfigJson = true;
      if (lower === 'tokenizer.json' || lower === 'tokenizer.model') hasTokenizer = true;

      if (lower.endsWith('.safetensors')) {
        if (await detectGitLfsPointer(full)) lfsPointerFiles.push(e.name);
        else safetensorsFiles.push(e.name);
      } else if (lower.startsWith('pytorch_model') && lower.endsWith('.bin')) {
        if (await detectGitLfsPointer(full)) lfsPointerFiles.push(e.name);
        else pytorchFiles.push(e.name);
      } else if (lower.endsWith('.gguf')) {
        if (await detectGitLfsPointer(full)) lfsPointerFiles.push(e.name);
        else ggufFiles.push(e.name);
      } else if (lower.endsWith('.relic') && !lower.endsWith('.lora.relic') && !lower.endsWith('.kb.relic')) {
        if (await detectGitLfsPointer(full)) lfsPointerFiles.push(e.name);
        else relicFiles.push(e.name);
      }
    }
  }

  if (entries.length === 0) return null;
  await scanRec(folderPath);

  let stagingMeta = null;
  try {
    stagingMeta = JSON.parse(await fs.readFile(path.join(folderPath, '.relic_staging.json'), 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('[stagingInspector] .relic_staging.json inválido:', err.message);
  }

  let archInfo = null;
  if (hasConfigJson) {
    try {
      const cfg = JSON.parse(await fs.readFile(path.join(folderPath, 'config.json'), 'utf8'));
      archInfo = {
        modelType: cfg.model_type || 'unknown',
        hiddenSize: cfg.hidden_size || 0,
        numLayers: cfg.num_hidden_layers || 0,
        vocabSize: cfg.vocab_size || 0,
      };
    } catch (err) {
      console.warn('[stagingInspector] config.json ilegible:', err.message);
    }
  }

  let format = 'unknown';
  if (relicFiles.length > 0) format = 'relic_binary';
  else if (safetensorsFiles.length > 0) format = 'safetensors';
  else if (ggufFiles.length > 0) format = 'gguf';
  else if (pytorchFiles.length > 0) format = 'pytorch_bin';

  let status = 'incomplete';
  let statusReason = 'Faltan archivos de pesos o configuración';
  if (lfsPointerFiles.length > 0) {
    status = 'git_lfs_incomplete';
    statusReason = `Archivos Git LFS sin descargar (${lfsPointerFiles[0]})`;
  } else if (partFiles.length > 0) {
    status = 'partial';
    statusReason = `Descarga pausada/parcial (${partFiles.length} archivo(s) .part reanudables)`;
  } else if (format === 'unknown') {
    status = 'incomplete';
    statusReason = 'Repositorio sin pesos convertibles (.safetensors, .gguf o .relic).';
  } else if (
    format === 'relic_binary' ||
    format === 'gguf' ||
    ((format === 'safetensors' || format === 'pytorch_bin') && hasConfigJson && hasTokenizer)
  ) {
    status = 'ready';
    statusReason = 'Descarga verificada — Listo para convertir a .relic';
  }

  const expectedBytes = stagingMeta?.expectedTotalBytes || totalBytes;
  return {
    stagingId: slug,
    sourceRepo: stagingMeta?.source || slug,
    displayName: stagingMeta?.displayName || slug,
    format,
    status,
    statusReason,
    totalBytes,
    expectedBytes,
    partBytes,
    sizeMB: Math.round((totalBytes / (1024 * 1024)) * 10) / 10,
    expectedSizeMB: Math.round((expectedBytes / (1024 * 1024)) * 10) / 10,
    resumable: status === 'partial' || Boolean(stagingMeta?.source),
    archInfo,
  };
}

/**
 * Escanea models/<slug>/source/ de cada modelo instalado. La fuente vive junto
 * al .relic resultante, así que ya no existe una carpeta global "staging".
 */
export async function scanAllSourceFolders(modelsRootDir) {
  let entries = [];
  try {
    entries = await fs.readdir(modelsRootDir, { withFileTypes: true });
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('[stagingInspector] Error listando modelos:', err.message);
    return [];
  }

  const items = [];
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    if (e.name === 'staging' || e.name === 'cartridges') continue;
    const item = await inspectStagingFolder(path.join(modelsRootDir, e.name, 'source'), e.name);
    if (item) items.push(item);
  }
  return items;
}

/** Alias retrocompatible: antes recibía models/staging, ahora models/. */
export const scanAllStagingFolders = scanAllSourceFolders;

const PREFERRED_SOURCE_RE = /(?:^|[._-])(bf16|f16|fp16)(?:[._-]|$)/i;

/**
 * Deja una sola fuente de pesos: prefiere BF16/F16 (máxima fidelidad para
 * reconvertir) y si no hay, conserva el archivo más grande. Borra las
 * cuantizaciones alternativas y fragmentos .part.
 */
export async function pruneAlternateSources(sourceDir) {
  let entries = [];
  try {
    entries = await fs.readdir(sourceDir, { withFileTypes: true });
  } catch {
    return { kept: null, removed: [] };
  }

  const ggufs = entries.filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.gguf'));
  const removed = [];

  for (const e of entries) {
    if (e.isFile() && e.name.toLowerCase().endsWith('.part')) {
      await fs.rm(path.join(sourceDir, e.name), { force: true });
      removed.push(e.name);
    }
  }

  if (ggufs.length <= 1) {
    return { kept: ggufs[0]?.name || null, removed };
  }

  let keep = ggufs.find((e) => PREFERRED_SOURCE_RE.test(e.name)) || null;
  if (!keep) {
    let bestSize = -1;
    for (const e of ggufs) {
      const st = await fs.stat(path.join(sourceDir, e.name));
      if (st.size > bestSize) { bestSize = st.size; keep = e; }
    }
  }

  for (const e of ggufs) {
    if (keep && e.name === keep.name) continue;
    await fs.rm(path.join(sourceDir, e.name), { force: true });
    removed.push(e.name);
  }

  return { kept: keep?.name || null, removed };
}

