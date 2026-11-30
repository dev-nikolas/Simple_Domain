// Simple Domain — Lector Binario de Cabeceras .relic (64B RelicFileHeader + Descriptores)
import fs from 'node:fs/promises';
import path from 'node:path';

const RELIC_MAGIC = 0x52454c49; // "RELI"
const RELIC_MAGIC_RELC = 0x52454c43; // "RELC"
const HEADER_SIZE = 64;
const DESC_SIZE = 96;

const DTYPE_LABELS = {
  0: 'TERNARY_2BIT',
  1: 'INT8',
  2: 'FLOAT32',
  3: 'INT8_ROW',
  4: 'Q4_0',
  5: 'Q4_0_FP16',
  6: 'Q4_0_FP16_4X4',
};

export function isModelRelicFilename(filename) {
  const lower = filename.toLowerCase();
  if (!lower.endsWith('.relic')) return false;
  if (lower.endsWith('.lora.relic') || lower.endsWith('.kb.relic')) return false;
  if (lower === 'episodic_log.relic') return false;
  return true;
}

export async function readRelicBinaryMetadata(absFilePath, relativeToRoot = '') {
  let fh = null;
  try {
    const st = await fs.stat(absFilePath);
    if (!st.isFile() || st.size < HEADER_SIZE) return null;

    fh = await fs.open(absFilePath, 'r');
    const hdrBuf = Buffer.alloc(HEADER_SIZE);
    const { bytesRead } = await fh.read(hdrBuf, 0, HEADER_SIZE, 0);
    if (bytesRead < HEADER_SIZE) return null;

    const magic = hdrBuf.readUInt32LE(0);
    if (magic !== RELIC_MAGIC && magic !== RELIC_MAGIC_RELC) return null;

    const version = hdrBuf.readUInt32LE(4);
    const numLayers = hdrBuf.readUInt32LE(8);
    const hiddenDim = hdrBuf.readUInt32LE(12);
    const intermediateDim = hdrBuf.readUInt32LE(16);
    const numHeads = hdrBuf.readUInt32LE(20);
    const numKvHeads = hdrBuf.readUInt32LE(24);
    const vocabSize = hdrBuf.readUInt32LE(28);
    const maxSeqLen = hdrBuf.readUInt32LE(32);
    const numTensors = hdrBuf.readUInt32LE(36);
    const declaredFileSize = Number(hdrBuf.readBigUInt64LE(40));
    const flags = hdrBuf.readUInt32LE(56);
    const headDimRaw = hdrBuf.readUInt32LE(60);

    // Leer los primeros descriptores para detectar el dtype real de las capas de atención
    let quantDtype = 3;
    const scanCount = Math.min(numTensors, 8);
    if (scanCount > 0 && st.size >= HEADER_SIZE + scanCount * DESC_SIZE) {
      const descBuf = Buffer.alloc(scanCount * DESC_SIZE);
      await fh.read(descBuf, 0, descBuf.length, HEADER_SIZE);
      for (let i = 0; i < scanCount; i++) {
        const off = i * DESC_SIZE;
        const rawName = descBuf.subarray(off, off + 64);
        const nulIdx = rawName.indexOf(0);
        const tName = rawName.subarray(0, nulIdx >= 0 ? nulIdx : 64).toString('utf8');
        const dt = descBuf.readUInt32LE(off + 64);
        if (tName.includes('attn_q.weight') || tName.startsWith('blk.0.attn_q')) {
          quantDtype = dt;
          break;
        }
        if (i === 0) quantDtype = dt;
      }
    }

    const dirPath = path.dirname(absFilePath);
    let sidecar = null;
    try {
      const rawMeta = await fs.readFile(path.join(dirPath, 'metadata.json'), 'utf8');
      sidecar = JSON.parse(rawMeta);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.warn('[relicHeaderReader] metadata.json inválido:', err.message);
      }
    }

    const baseName = path.basename(absFilePath, '.relic');
    const relEnginePath = relativeToRoot
      ? path.relative(relativeToRoot, absFilePath).split(path.sep).join('/')
      : `models/${ path.basename(absFilePath) }`;

    return {
      id: relEnginePath,
      slug: baseName,
      displayName: sidecar?.displayName || formatFriendlyModelName(baseName),
      geminiTier: sidecar?.geminiTier || inferGeminiTier(baseName, hiddenDim, numLayers),
      relativePath: relEnginePath,
      sizeBytes: st.size,
      sizeMB: Math.round((st.size / (1024 * 1024)) * 10) / 10,
      validSizeMatch: declaredFileSize === 0 || declaredFileSize === st.size,
      version,
      numLayers,
      hiddenDim,
      intermediateDim,
      numHeads,
      numKvHeads,
      headDim: headDimRaw || (numHeads ? Math.floor(hiddenDim / numHeads) : 0),
      vocabSize,
      maxSeqLen,
      quantDtype,
      quantLabel: DTYPE_LABELS[quantDtype] || `DTYPE_${quantDtype}`,
      fwhtRotated: Boolean(flags & (1 << 6)),
      loraCompatible1536: hiddenDim === 1536,
      sourceRepo: sidecar?.sourceRepo || null,
      updatedAt: st.mtime.toISOString(),
    };
  } catch (err) {
    console.warn(`[relicHeaderReader] No se pudo inspeccionar ${absFilePath}:`, err.message);
    return null;
  } finally {
    if (fh) await fh.close();
  }
}

function formatFriendlyModelName(slug) {
  if (slug === 'relic_core') return 'RELIC Core v8 (1.5B)';
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function inferGeminiTier(slug, hiddenDim, numLayers) {
  const s = slug.toLowerCase();
  if (hiddenDim <= 1024 || s.includes('0.5b')) return 'Speculative draft / Ultra-light';
  if (hiddenDim >= 2048 || s.includes('3b') || s.includes('7b')) return 'Code & complex work';
  if (s.includes('coder')) return 'Fast coding';
  if (s.includes('relic_core') && numLayers > 0) return 'RELIC Native Core';
  return 'Everyday help & Español';
}

export async function scanInstalledRelicModels(modelsDir, relicProjectRoot, writingPaths = new Set()) {
  const found = [];

  async function walk(dir, depth) {
    if (depth > 3) return;
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[relicHeaderReader] Error listando:', dir, err.message);
      return;
    }

    for (const entry of entries) {
      if (entry.name === 'staging' || entry.name === 'source' || entry.name === 'cartridges' || entry.name.startsWith('.')) continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(abs, depth + 1);
      } else if (entry.isFile() && isModelRelicFilename(entry.name)) {
        if (writingPaths.has(path.resolve(abs))) continue;
        const meta = await readRelicBinaryMetadata(abs, relicProjectRoot);
        if (meta) found.push(meta);
      }
    }
  }

  await walk(modelsDir, 0);
  found.sort((a, b) => a.displayName.localeCompare(b.displayName));
  return found;
}
