import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { autoTuneResourceConfigOnBoot, extractRuntimeLimitsSnapshot } from '../services/models/autoTuner.mjs';
import { getStorageBreakdown } from '../services/system/storageService.mjs';
import { RECOMMENDED_MODELS } from '../services/models/recommendedCatalog.mjs';
import { classifyFiveTierHardware } from '../services/models/hardwareProfiler.mjs';

test('autoTuner - ajusta límites conservadores para 4 GB y 8 GB RAM y respeta override manual', () => {
  let savedPatch = null;
  const res4gb = autoTuneResourceConfigOnBoot({
    hardwareProfile: { totalRamGB: 4, recommendedThreads: 2, hardwareTier5: 'baja' },
    getConfigFn: () => ({ autoTuned: true }),
    saveConfigFn: (patch) => { savedPatch = patch; return { ok: true, config: patch }; },
  });
  assert.equal(res4gb.applied, true);
  assert.equal(savedPatch.max_context_tokens, 1024);
  assert.equal(savedPatch.allow_swap_spill, false);
  assert.equal(savedPatch.formatPolicy, 'gguf_direct');

  const resManual = autoTuneResourceConfigOnBoot({
    hardwareProfile: { totalRamGB: 8, recommendedThreads: 4, hardwareTier5: 'media-baja' },
    getConfigFn: () => ({ autoTuned: false, max_context_tokens: 8192 }),
    saveConfigFn: () => { throw new Error('Should not overwrite manual config'); },
  });
  assert.equal(resManual.applied, false);
  assert.equal(resManual.reason, 'manual_override');
});

test('extractRuntimeLimitsSnapshot - normaliza desired, effective y DEGRADED_SWAP_RISK', () => {
  const snap = extractRuntimeLimitsSnapshot({
    active_model: 'models/minicpm5-1b.gguf',
    active_format: 'gguf',
    resources: {
      desired_threads: 4,
      effective_threads: 2,
      max_prefill_chunk_tokens: 32,
      effective_context_tokens: 2048,
      allow_swap_spill: false,
      power_profile: 'balanced',
      partial_limits: true,
      limit_reasons: 'THREADS_CAPPED,DEGRADED_SWAP_RISK',
      process_rss_mb: 1120,
      model_mapped_bytes: 786432000,
      kv_bytes_reserved: 67108864,
    },
  }, { max_inference_threads: 4, max_context_tokens: 2048, max_prefill_chunk_tokens: 32, allow_swap_spill: false, power_profile: 'balanced' });

  assert.equal(snap.active_format, 'gguf');
  assert.equal(snap.desired.max_inference_threads, 4);
  assert.equal(snap.effective.threads_effective, 2);
  assert.equal(snap.effective.model_mapped_bytes, 786432000);
  assert.equal(snap.effective.kv_bytes_reserved, 67108864);
  assert.equal(snap.partial_limits, true);
  assert.deepEqual(snap.limit_reasons, ['THREADS_CAPPED', 'DEGRADED_SWAP_RISK']);
});

test('getStorageBreakdown - desglosa .gguf, .relic, staging, cartuchos y temporales', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-storage-'));
  const modelsDir = path.join(tmpRoot, 'models');
  const stagingDir = path.join(modelsDir, 'staging');
  const cartridgesDir = path.join(modelsDir, 'cartridges');
  const tempDir = path.join(tmpRoot, 'temp');
  await fs.mkdir(stagingDir, { recursive: true });
  await fs.mkdir(cartridgesDir, { recursive: true });
  await fs.mkdir(tempDir, { recursive: true });

  await fs.writeFile(path.join(modelsDir, 'a.gguf'), Buffer.alloc(1000));
  await fs.writeFile(path.join(modelsDir, 'b.relic'), Buffer.alloc(2000));
  await fs.writeFile(path.join(stagingDir, 'part.bin'), Buffer.alloc(500));
  await fs.writeFile(path.join(cartridgesDir, 'kb.json'), Buffer.alloc(300));
  await fs.writeFile(path.join(tempDir, 'tmp.txt'), Buffer.alloc(100));

  const report = await getStorageBreakdown({ modelsDir, stagingDir, cartridgesDir, tempDir });
  assert.equal(report.breakdown.modelsGgufBytes, 1000);
  assert.equal(report.breakdown.modelsRelicBytes, 2000);
  assert.equal(report.breakdown.stagingBytes, 500);
  assert.equal(report.breakdown.cartridgesBytes, 300);
  assert.equal(report.breakdown.tempBytes, 100);
  assert.equal(report.models.length, 2);
  await fs.rm(tmpRoot, { recursive: true, force: true });
});

test('recommendedCatalog y hardwareProfiler - incluye MiniCPM5, Gemma, NVIDIA, DeepSeek y 5 gamas', () => {
  const ids = RECOMMENDED_MODELS.map((m) => m.id);
  assert.ok(ids.includes('minicpm5-1b-uncensored-flawless-peymandc-gguf'));
  assert.ok(ids.includes('gemma-2-2b-it-gguf'));
  assert.ok(ids.includes('llama-3.1-minitron-4b-nvidia'));
  assert.ok(ids.includes('deepseek-r1-distill-qwen-1.5b-gguf'));

  assert.equal(classifyFiveTierHardware(4), 'baja');
  assert.equal(classifyFiveTierHardware(8), 'media-baja');
  assert.equal(classifyFiveTierHardware(16), 'media');
  assert.equal(classifyFiveTierHardware(32), 'media-alta');
  assert.equal(classifyFiveTierHardware(64), 'alta');
});
