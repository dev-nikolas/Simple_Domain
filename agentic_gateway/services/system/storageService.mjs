// Simple Domain — Local Storage Breakdown Service (GET /v1/system/storage)
import fs from 'node:fs/promises';
import path from 'node:path';

async function sumDirectory(dirPath, filterFn = null) {
  let total = 0;
  const files = [];
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        const sub = await sumDirectory(full, filterFn);
        total += sub.total;
        files.push(...sub.files);
      } else if (entry.isFile()) {
        const st = await fs.stat(full);
        if (!filterFn || filterFn(entry.name, full)) {
          total += st.size;
          files.push({ name: entry.name, sizeBytes: st.size });
        }
      }
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      console.warn(`[StorageService] Error escaneando ${dirPath}:`, err?.message || err);
    }
  }
  return { total, files };
}

export async function getStorageBreakdown({
  modelsDir = path.resolve(process.cwd(), 'models'),
  stagingDir = null,
  cartridgesDir = null,
  tempDir = null,
  statfsFn = fs.statfs,
} = {}) {
  const resolvedModels = path.resolve(modelsDir);
  const resolvedStaging = path.resolve(stagingDir || path.join(resolvedModels, 'staging'));
  const resolvedCartridges = path.resolve(cartridgesDir || path.join(resolvedModels, 'cartridges'));
  const resolvedTemp = path.resolve(tempDir || path.resolve(process.cwd(), 'data', 'quarantine'));

  const [gguf, relic, staging, cartridges, temp] = await Promise.all([
    sumDirectory(resolvedModels, (n) => /\.gguf$/i.test(n)),
    sumDirectory(resolvedModels, (n) => /\.relic$/i.test(n)),
    sumDirectory(resolvedStaging),
    sumDirectory(resolvedCartridges),
    sumDirectory(resolvedTemp),
  ]);

  let totalDiskBytes = 0;
  let freeDiskBytes = 0;
  try {
    const st = await statfsFn(resolvedModels);
    const blockSize = Number(st.bsize || st.frsize || 4096);
    totalDiskBytes = Number(st.blocks || 0) * blockSize;
    freeDiskBytes = Number(st.bavail || 0) * blockSize;
  } catch (err) {
    console.warn('[StorageService] statfs failed:', err?.message || err);
  }

  const models = [
    ...gguf.files.map((f) => ({ id: f.name.replace(/\.gguf$/i, ''), format: 'gguf', sizeBytes: f.sizeBytes })),
    ...relic.files.map((f) => ({ id: f.name.replace(/\.relic$/i, ''), format: 'relic', sizeBytes: f.sizeBytes })),
  ];

  return {
    totalDiskBytes,
    freeDiskBytes,
    breakdown: {
      modelsGgufBytes: gguf.total,
      modelsRelicBytes: relic.total,
      stagingBytes: staging.total,
      cartridgesBytes: cartridges.total,
      tempBytes: temp.total,
    },
    models,
  };
}
