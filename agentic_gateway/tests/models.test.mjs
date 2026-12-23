// Simple Domain — Suite de Pruebas para Gestor Universal de Modelos (.mjs, 302+206 Range, Mutex 409, Hot-Swap)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';

import { downloadModelToStaging } from '../services/models/hfDownloader.mjs';
import { readRelicBinaryMetadata } from '../services/models/relicHeaderReader.mjs';
import { browseModelsDirectory, analyzeModelTarget } from '../services/models/fileBrowser.mjs';
import { sourceDirForModel, scanAllSourceFolders, pruneAlternateSources } from '../services/models/stagingInspector.mjs';
import { runRelicConversionSubprocess } from '../services/models/conversionRunner.mjs';
import { ModelsService } from '../services/modelsService.mjs';
import { detectHardwareProfile } from '../services/models/hardwareProfiler.mjs';
import { SlotModel } from '../models/SlotModel.mjs';
import { createRouter } from '../routes/router.mjs';
import { SessionModel } from '../models/SessionModel.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';

function buildMinimalGguf(ggmlTypes) {
  const u32 = (v) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0, 0);
    return b;
  };
  const u64 = (v) => {
    const b = Buffer.alloc(8);
    b.writeBigUInt64LE(BigInt(v), 0);
    return b;
  };
  const str = (s) => {
    const b = Buffer.from(s, 'utf8');
    return Buffer.concat([u64(b.length), b]);
  };

  const chunks = [Buffer.from('GGUF', 'ascii'), u32(3), u64(ggmlTypes.length), u64(0)];
  ggmlTypes.forEach((ggmlType, i) => {
    chunks.push(str(`blk.0.tensor_${i}.weight`));
    chunks.push(u32(2));
    chunks.push(u64(256), u64(256));
    chunks.push(u32(ggmlType));
    chunks.push(u64(i * 65536));
  });
  const header = Buffer.concat(chunks);
  const pad = (32 - (header.length % 32)) % 32;
  return Buffer.concat([header, Buffer.alloc(pad)]);
}

function buildMockRelicBuffer({ hiddenDim = 1536, numLayers = 28, vocabSize = 151936, quantDtype = 6 } = {}) {
  const headerSize = 64;
  const descSize = 96;
  const alignedDataOffset = 192;
  const payloadSize = 64;
  const totalSize = alignedDataOffset + payloadSize;

  const buf = Buffer.alloc(totalSize, 0);
  buf.writeUInt32LE(0x52454c49, 0); // "RELI"
  buf.writeUInt32LE(2, 4); // version 2
  buf.writeUInt32LE(numLayers, 8);
  buf.writeUInt32LE(hiddenDim, 12);
  buf.writeUInt32LE(hiddenDim * 4, 16);
  buf.writeUInt32LE(12, 20);
  buf.writeUInt32LE(2, 24);
  buf.writeUInt32LE(vocabSize, 28);
  buf.writeUInt32LE(2048, 32);
  buf.writeUInt32LE(1, 36); // 1 descriptor
  buf.writeBigUInt64LE(BigInt(totalSize), 40);
  buf.writeFloatLE(1000000.0, 48);
  buf.writeFloatLE(1e-6, 52);
  buf.writeUInt32LE(1 << 6, 56); // FWHT flag
  buf.writeUInt32LE(hiddenDim / 12, 60);

  // Descriptor 0: blk.0.attn_q.weight
  buf.write('blk.0.attn_q.weight', headerSize, 'utf8');
  buf.writeUInt32LE(quantDtype, headerSize + 64);
  buf.writeUInt32LE(hiddenDim, headerSize + 68);
  buf.writeUInt32LE(hiddenDim, headerSize + 72);
  buf.writeFloatLE(1.0, headerSize + 76);
  buf.writeBigUInt64LE(BigInt(alignedDataOffset), headerSize + 80);
  buf.writeBigUInt64LE(BigInt(payloadSize), headerSize + 88);
  return buf;
}

test('hfDownloader - reanudación .part con 302 redirect cross-origin preserva Range (206) y omite Authorization en CDN', async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-dl-302-'));
  const fullWeights = Buffer.from('SAFETENSORS_HEADER_AND_BINARY_PAYLOAD_0123456789ABCDEF'.repeat(40), 'utf8');
  const configBytes = Buffer.from(JSON.stringify({ model_type: 'qwen2', hidden_size: 256, num_hidden_layers: 2, vocab_size: 512 }), 'utf8');
  const tokBytes = Buffer.from(JSON.stringify({ model: { vocab: { a: 0 }, merges: [] } }), 'utf8');

  let cdnRangeHeader = null;
  let cdnAuthHeader = null;
  let hubAuthHeader = null;

  // Servidor 2: CDN en puerto distinto (cross-origin respecto al Hub)
  const cdnServer = http.createServer((req, res) => {
    if (req.url === '/cdn-blob/model.safetensors') {
      cdnRangeHeader = req.headers.range || null;
      cdnAuthHeader = req.headers.authorization || null;
      if (cdnRangeHeader && cdnRangeHeader.startsWith('bytes=')) {
        const start = parseInt(cdnRangeHeader.replace('bytes=', '').split('-')[0], 10);
        const slice = fullWeights.subarray(start);
        res.writeHead(206, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': slice.length,
          'Content-Range': `bytes ${start}-${fullWeights.length - 1}/${fullWeights.length}`,
        });
        res.end(slice);
        return;
      }
      res.writeHead(200, { 'Content-Length': fullWeights.length });
      res.end(fullWeights);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => cdnServer.listen(0, '127.0.0.1', r));
  const cdnPort = cdnServer.address().port;

  // Servidor 1: Hub API que emite 302 hacia el CDN en /resolve/main/model.safetensors
  const hubServer = http.createServer((req, res) => {
    hubAuthHeader = req.headers.authorization || hubAuthHeader;
    if (req.url?.startsWith('/api/models/Qwen/Test-Model/tree/main')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify([
          { type: 'file', path: 'config.json', size: configBytes.length },
          { type: 'file', path: 'tokenizer.json', size: tokBytes.length },
          { type: 'file', path: 'model.safetensors', size: 134, lfs: { size: fullWeights.length } },
        ])
      );
      return;
    }
    if (req.url === '/Qwen/Test-Model/resolve/main/config.json') {
      res.writeHead(200, { 'Content-Length': configBytes.length });
      res.end(configBytes);
      return;
    }
    if (req.url === '/Qwen/Test-Model/resolve/main/tokenizer.json') {
      res.writeHead(200, { 'Content-Length': tokBytes.length });
      res.end(tokBytes);
      return;
    }
    if (req.url === '/Qwen/Test-Model/resolve/main/model.safetensors') {
      res.writeHead(302, { Location: `http://127.0.0.1:${cdnPort}/cdn-blob/model.safetensors` });
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => hubServer.listen(0, '127.0.0.1', r));
  const hubPort = hubServer.address().port;

  try {
    // Pre-escribir los primeros 500 bytes como .part simulando corte de internet previo
    const partialOffset = 500;
    await fsp.writeFile(path.join(tmpDir, 'model.safetensors.part'), fullWeights.subarray(0, partialOffset));

    await downloadModelToStaging({
      source: `git clone http://127.0.0.1:${hubPort}/Qwen/Test-Model`,
      stagingDir: tmpDir,
      defaultHfOrigin: `http://127.0.0.1:${hubPort}`,
      hfToken: 'hf_secret_unit_test_token',
      statfsFn: async () => ({ bavail: 10_000_000, bsize: 4096 }),
    });

    assert.equal(hubAuthHeader, 'Bearer hf_secret_unit_test_token');
    assert.equal(cdnAuthHeader, null, 'fetch nativo debe eliminar Authorization en redirect cross-origin hacia CDN');
    assert.equal(cdnRangeHeader, `bytes=${partialOffset}-`, 'Range debe preservarse tras el redirect 302');

    const finalData = await fsp.readFile(path.join(tmpDir, 'model.safetensors'));
    assert.equal(Buffer.compare(finalData, fullWeights), 0, 'El archivo reanudado por 206 debe coincidir bit a bit');
  } finally {
    hubServer.close();
    cdnServer.close();
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});

test('ModelsService - chequeo de espacio statfs en Paso 1, mutex 409 en Paso 2 y hot-swap con draftModelId + purga KV', async () => {
  const rootTmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-svc-'));
  const modelsDir = path.join(rootTmp, 'models');
  const kvCacheDir = path.join(rootTmp, 'slots_cache');
  await fsp.mkdir(path.join(modelsDir, 'catalog', 'qwen-3b'), { recursive: true });
  await fsp.mkdir(path.join(modelsDir, 'catalog', 'qwen-0.5b'), { recursive: true });
  await fsp.mkdir(path.join(modelsDir, 'demo-stg', 'source'), { recursive: true });
  await fsp.mkdir(kvCacheDir, { recursive: true });

  // Crear dos modelos .relic válidos (3B hidden=2048 y 0.5B draft hidden=896 con mismo vocabSize)
  const buf3b = buildMockRelicBuffer({ hiddenDim: 2048, numLayers: 36, vocabSize: 151936, quantDtype: 6 });
  const bufDraft = buildMockRelicBuffer({ hiddenDim: 896, numLayers: 24, vocabSize: 151936, quantDtype: 6 });
  await fsp.writeFile(path.join(modelsDir, 'catalog', 'qwen-3b', 'qwen-3b.relic'), buf3b);
  await fsp.writeFile(path.join(modelsDir, 'catalog', 'qwen-0.5b', 'qwen-0.5b.relic'), bufDraft);

  // Preparar una fuente válida en models/<slug>/source/
  await fsp.writeFile(path.join(modelsDir, 'demo-stg', 'source', 'config.json'), JSON.stringify({ model_type: 'qwen2', hidden_size: 256, num_hidden_layers: 2, vocab_size: 512 }));
  await fsp.writeFile(path.join(modelsDir, 'demo-stg', 'source', 'tokenizer.json'), '{}');
  await fsp.writeFile(path.join(modelsDir, 'demo-stg', 'source', 'model.safetensors'), Buffer.alloc(2048, 1));

  // Snapshot KV viejo que debe ser limpiado al cambiar de modelo
  const slotModel = new SlotModel({ relicEngineBaseUrl: 'http://127.0.0.1:59998', cacheDir: kvCacheDir, maxBytes: 1024 * 1024, tokenThreshold: 100 });
  await slotModel.init();
  await fsp.writeFile(path.join(kvCacheDir, 'session_old.bin'), Buffer.from('OLD_KV'));

  let reloadPayloadReceived = null;
  const mockEngine = http.createServer((req, res) => {
    if (req.url === '/v1/models' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ object: 'list', data: [{ id: 'models/catalog/qwen-3b/qwen-3b.relic', relic_meta: { path: 'models/catalog/qwen-3b/qwen-3b.relic' } }] }));
      return;
    }
    if (req.url === '/v1/models/reload' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        reloadPayloadReceived = JSON.parse(body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => mockEngine.listen(0, '127.0.0.1', r));
  const engPort = mockEngine.address().port;

  try {
    // 1. Verificar lector binario de cabecera 64B
    const meta = await readRelicBinaryMetadata(path.join(modelsDir, 'catalog', 'qwen-3b', 'qwen-3b.relic'), rootTmp);
    assert.equal(meta.hiddenDim, 2048);
    assert.equal(meta.quantLabel, 'Q4_0_FP16_4X4');
    assert.equal(meta.fwhtRotated, true);

    // 2. Verificar rechazo de falta de espacio en Paso 1
    const lowDiskSvc = new ModelsService({
      relicProjectRoot: rootTmp,
      modelsDir,
      relicEngineBaseUrl: `http://127.0.0.1:${engPort}`,
      statfsFn: async () => ({ bavail: 10, bsize: 4096 }), // Solo 40 KB libres
      fetchImpl: async () =>
        new Response(JSON.stringify([{ type: 'file', path: 'model.safetensors', size: 500 * 1024 * 1024 }]), { status: 200 }),
    });
    const failedDlJob = await lowDiskSvc.startDownload('Qwen/Big-Model');
    await new Promise((r) => setTimeout(r, 80));
    const snap = lowDiskSvc.getJob(failedDlJob.id);
    assert.equal(snap.status, 'failed');
    assert.equal(snap.error.code, 'ERR_DISK_SPACE');

    // 3. Verificar mutex 409 Conflict en conversiones simultáneas y bloqueo de hot-swap durante escritura
    let finishFakeSpawn = null;
    const svc = new ModelsService({
      relicProjectRoot: rootTmp,
      modelsDir,
      relicEngineBaseUrl: `http://127.0.0.1:${engPort}`,
      slotPersistence: slotModel,
      statfsFn: async () => ({ bavail: 50_000_000, bsize: 4096 }),
      spawnImpl: () => {
        const listeners = {};
        return {
          pid: 99999,
          stdout: { on: () => {} },
          stderr: { on: () => {} },
          on: (ev, cb) => {
            listeners[ev] = cb;
            if (ev === 'close') {
              finishFakeSpawn = () => cb(0);
            }
          },
          kill: () => listeners.close?.(143),
        };
      },
    });

    await svc.startConversion({ stagingId: 'demo-stg', quant: 'q4_0_4x4', fwht: true });
    await assert.rejects(
      () => svc.startConversion({ stagingId: 'demo-stg', quant: 'int8_row', fwht: false }),
      (err) => err.httpStatus === 409 && err.code === 'ERR_CONVERSION_BUSY'
    );
    await assert.rejects(
      () => svc.activateModel({ modelId: 'models/demo-stg/demo-stg.relic' }),
      (err) => err.httpStatus === 409 && err.code === 'ERR_MODEL_WRITING'
    );
    finishFakeSpawn?.();
    await new Promise((r) => setTimeout(r, 40));

    // 4. Activar 3B + Draft 0.5B y verificar llamada a /v1/models/reload + purga de snapshots KV
    const act = await svc.activateModel({
      modelId: 'models/catalog/qwen-3b/qwen-3b.relic',
      draftModelId: 'models/catalog/qwen-0.5b/qwen-0.5b.relic',
    });
    assert.equal(act.engineReloaded, true);
    assert.equal(reloadPayloadReceived.model_path, 'models/catalog/qwen-3b/qwen-3b.relic');
    assert.equal(reloadPayloadReceived.draft_model_path, 'models/catalog/qwen-0.5b/qwen-0.5b.relic');

    const remainingBins = (await fsp.readdir(kvCacheDir)).filter((f) => f.endsWith('.bin'));
    assert.equal(remainingBins.length, 0, 'Los snapshots KV antiguos deben purgarse al cambiar de modelo');

    // 5. Router end-to-end GET /v1/models
    const sessionStore = new SessionModel(path.join(rootTmp, 'sessions.json'), '');
    const memoryStore = new MemoryModel(path.join(rootTmp, 'mem.json'));
    await sessionStore.init();
    await memoryStore.init();
    const router = createRouter({
      sessionStore,
      relicMemoryStore: memoryStore,
      slotPersistence: slotModel,
      modelsService: svc,
      mcpClient: null,
      allTools: [],
      executeTool: async () => ({}),
      quarantineDir: rootTmp,
      defaultSystemPrompt: '',
      relicEngineUrl: `http://127.0.0.1:${engPort}/v1/chat/completions`,
      conversationalEngineUrl: `http://127.0.0.1:${engPort}/v1/chat/completions`,
    });
    const gwServer = http.createServer(router);
    const mockCp = http.createServer((req, res) => {
      if (req.url === '/api/auth/me') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'usr_models_test', role: 'admin', email: 'admin@test.local' } }));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    const prevCpUrl = process.env.CONTROL_PLANE_URL;
    await new Promise((r) => mockCp.listen(0, '127.0.0.1', r));
    process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${mockCp.address().port}`;
    await new Promise((r) => gwServer.listen(0, '127.0.0.1', r));
    const gwPort = gwServer.address().port;
    try {
      const res = await fetch(`http://127.0.0.1:${gwPort}/v1/models`, {
        headers: { Authorization: 'Bearer models-admin-token' },
      });
      assert.equal(res.status, 200);
      const overview = await res.json();
      assert.equal(overview.installed.length, 2);
      assert.equal(overview.recommended.length, 8);
    } finally {
      if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
      else process.env.CONTROL_PLANE_URL = prevCpUrl;
      sessionStore.close();
      gwServer.closeAllConnections?.();
      gwServer.close();
      mockCp.closeAllConnections?.();
      mockCp.close();
    }
  } finally {
    mockEngine.close();
    await fsp.rm(rootTmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => {});
  }
});

test('fileBrowser & analyzeModelTarget - tope 200 entradas, 5-tipos, RAM totalmem y 3 casos de fallo real con contrato 4 campos', async () => {
  const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-fb-'));
  const modelsDir = path.join(tmpRoot, 'models');
  await fsp.mkdir(modelsDir, { recursive: true });

  try {
    // 1. Tope de 200 entradas en raíz models/
    const bulkDir = path.join(modelsDir, 'bulk_250');
    await fsp.mkdir(bulkDir, { recursive: true });
    await Promise.all(Array.from({ length: 215 }, (_, i) => fsp.writeFile(path.join(bulkDir, `f_${i}.txt`), 'x')));
    const rootList = await browseModelsDirectory(modelsDir, '');
    assert.equal(rootList.currentPath, '');
    const bulkList = await browseModelsDirectory(modelsDir, 'bulk_250');
    assert.equal(bulkList.items.length, 200);
    assert.equal(bulkList.truncated, true);

    // 2. Fallo real #1: Carpeta sin config.json
    const noCfgDir = path.join(modelsDir, 'no_cfg');
    await fsp.mkdir(noCfgDir, { recursive: true });
    await fsp.writeFile(path.join(noCfgDir, 'readme.txt'), 'solo texto');
    const r1 = await analyzeModelTarget(modelsDir, 'no_cfg');
    assert.equal(r1.ok, false);
    assert.ok(r1.error.title && r1.error.explanation && r1.error.recoveryAction && r1.error.technicalDetails);

    // 3. Fallo real #2: .gguf incompatible (Q4_K_M)
    const ggufBad = path.join(modelsDir, 'model-Q4_K_M.gguf');
    const gHdr = Buffer.alloc(64, 0);
    gHdr.writeUInt32LE(0x46554747, 0);
    await fsp.writeFile(ggufBad, gHdr);
    const r2 = await analyzeModelTarget(modelsDir, 'model-Q4_K_M.gguf');
    assert.equal(r2.ok, false);
    assert.equal(r2.error.code, 'ERR_GGUF_KQUANT_UNSUPPORTED');
    assert.ok(r2.error.title && r2.error.explanation && r2.error.recoveryAction && r2.error.technicalDetails);

    // 4. Fallo real #3: .relic corrupto
    const corruptRelic = path.join(modelsDir, 'broken.relic');
    await fsp.writeFile(corruptRelic, Buffer.from('BAD_MAGIC_BYTES_0000'));
    const r3 = await analyzeModelTarget(modelsDir, 'broken.relic');
    assert.equal(r3.ok, false);
    assert.equal(r3.error.code, 'ERR_CORRUPT_RELIC');
    assert.ok(r3.error.title && r3.error.explanation && r3.error.recoveryAction && r3.error.technicalDetails);

    // 5. Detección LORA_ADAPTER y UNSUPPORTED_ARCH (MoE)
    const loraDir = path.join(modelsDir, 'my_lora');
    await fsp.mkdir(loraDir, { recursive: true });
    await fsp.writeFile(path.join(loraDir, 'adapter_config.json'), '{}');
    const rLora = await analyzeModelTarget(modelsDir, 'my_lora');
    assert.equal(rLora.classification, 'LORA_ADAPTER');

    const moeDir = path.join(modelsDir, 'my_moe');
    await fsp.mkdir(moeDir, { recursive: true });
    await fsp.writeFile(path.join(moeDir, 'config.json'), JSON.stringify({ model_type: 'mixtral', num_local_experts: 8, hidden_size: 4096 }));
    const rMoe = await analyzeModelTarget(modelsDir, 'my_moe');
    assert.equal(rMoe.classification, 'UNSUPPORTED_ARCH');

    // 6. Precedencia BASE_SAFETENSORS sobre .bin duplicado + bloqueo por os.totalmem()
    const stDir = path.join(modelsDir, 'valid_st');
    await fsp.mkdir(stDir, { recursive: true });
    await fsp.writeFile(path.join(stDir, 'config.json'), JSON.stringify({ model_type: 'qwen2', hidden_size: 1536, num_hidden_layers: 28, vocab_size: 151936 }));
    await fsp.writeFile(path.join(stDir, 'model.safetensors'), Buffer.alloc(1024));
    await fsp.writeFile(path.join(stDir, 'pytorch_model.bin'), Buffer.alloc(1024));
    const rSt = await analyzeModelTarget(modelsDir, 'valid_st', {
      statfsFn: async () => ({ bavail: 1000000, bsize: 4096 }),
      totalMemFn: () => 16 * 1024 ** 3,
      freeMemFn: () => 256, // Baja RAM libre solo debe emitir warning suave, no bloquear
    });
    assert.equal(rSt.ok, true);
    assert.equal(rSt.classification, 'BASE_SAFETENSORS');
    assert.equal(rSt.warnings.length, 1);
  } finally {
    await fsp.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('fileBrowser - parsea tipos GGML reales y respeta RELIC_ALLOW_KQUANT (sin falso bloqueo por nombre)', async () => {
  const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-gguf-types-'));
  const modelsDir = path.join(tmpRoot, 'models');
  await fsp.mkdir(modelsDir, { recursive: true });
  const previous = process.env.RELIC_ALLOW_KQUANT;

  try {
    delete process.env.RELIC_ALLOW_KQUANT;

    // F16 real con nombre engañoso: el header manda, no debe bloquearse.
    const misleading = path.join(modelsDir, 'model.Q4_K_M.gguf');
    await fsp.writeFile(misleading, buildMinimalGguf([1]));
    const rF16 = await analyzeModelTarget(modelsDir, 'model.Q4_K_M.gguf');
    assert.equal(rF16.ok, true);
    assert.equal(rF16.classification, 'GGUF_FILE');

    // Q5_1/Q4_K/Q5_K/Q6_K reales: bloqueados con el flag OFF.
    const kquant = path.join(modelsDir, 'real_kquant.gguf');
    await fsp.writeFile(kquant, buildMinimalGguf([7, 12, 13, 14]));
    const rOff = await analyzeModelTarget(modelsDir, 'real_kquant.gguf');
    assert.equal(rOff.ok, false);
    assert.equal(rOff.error.code, 'ERR_GGUF_KQUANT_UNSUPPORTED');
    assert.match(rOff.error.technicalDetails, /Q5_1|Q4_K|Q5_K|Q6_K/);

    // El mismo archivo pasa con RELIC_ALLOW_KQUANT=1.
    process.env.RELIC_ALLOW_KQUANT = '1';
    const rOn = await analyzeModelTarget(modelsDir, 'real_kquant.gguf');
    assert.equal(rOn.ok, true);
    assert.equal(rOn.classification, 'GGUF_FILE');

    // Aun con el flag ON, un I-quant sigue siendo rechazado.
    const iq = path.join(modelsDir, 'real_iq.gguf');
    await fsp.writeFile(iq, buildMinimalGguf([16]));
    const rIq = await analyzeModelTarget(modelsDir, 'real_iq.gguf');
    assert.equal(rIq.ok, false);
    assert.equal(rIq.error.code, 'ERR_GGUF_KQUANT_UNSUPPORTED');
    assert.match(rIq.error.technicalDetails, /IQ2_XXS/);
  } finally {
    if (previous === undefined) delete process.env.RELIC_ALLOW_KQUANT;
    else process.env.RELIC_ALLOW_KQUANT = previous;
    await fsp.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('conversionRunner - añade --allow-kquant solo cuando se solicita', async () => {
  const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-runner-'));
  const capture = { args: [] };
  const fakeSpawn = (bin, args) => {
    capture.bin = bin;
    capture.args = args;
    const proc = new EventEmitter();
    proc.stdout = new EventEmitter();
    proc.stderr = new EventEmitter();
    proc.kill = () => {};
    process.nextTick(() => proc.emit('close', 0));
    return proc;
  };

  const run = (allowKquant) => runRelicConversionSubprocess({
    pythonBin: 'python3',
    exportScriptPath: '/opt/relic/tools/export_base_and_golden.py',
    relicProjectRoot: tmpRoot,
    stagingDir: tmpRoot,
    outRelicPath: path.join(tmpRoot, 'out.relic'),
    quant: 'q4_0_4x4',
    fwht: true,
    statfsFn: async () => ({ bavail: 10_000_000, bsize: 4096 }),
    spawnImpl: fakeSpawn,
    allowKquant,
  });

  try {
    await run(true);
    assert.ok(capture.args.includes('--allow-kquant'));
    assert.ok(capture.args.includes('--fwht'));

    await run(false);
    assert.ok(!capture.args.includes('--allow-kquant'));
  } finally {
    await fsp.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('Layout models/<slug>/source y poda: conserva BF16, borra Q4/Q6/Q8 y .part', async () => {
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-layout-'));
  const modelsDir = path.join(tmp, 'models');
  const source = sourceDirForModel(modelsDir, 'demo');
  await fsp.mkdir(source, { recursive: true });
  await fsp.writeFile(path.join(source, 'model.BF16.gguf'), Buffer.alloc(64));
  await fsp.writeFile(path.join(source, 'model.Q4_K_M.gguf'), Buffer.alloc(32));
  await fsp.writeFile(path.join(source, 'model.Q6_K.gguf'), Buffer.alloc(24));
  await fsp.writeFile(path.join(source, 'model.Q8_0.gguf'), Buffer.alloc(16));
  await fsp.writeFile(path.join(source, 'model.safetensors.part'), Buffer.alloc(8));

  const scanned = await scanAllSourceFolders(modelsDir);
  assert.equal(scanned.length, 1);
  assert.equal(scanned[0].stagingId, 'demo');
  assert.equal(scanned[0].format, 'gguf');

  const pruned = await pruneAlternateSources(source);
  assert.equal(pruned.kept, 'model.BF16.gguf');
  assert.deepEqual((await fsp.readdir(source)).sort(), ['model.BF16.gguf']);
  assert.equal(pruned.removed.length, 4);

  // Probar eliminación canónica vía deleteModelSource y alias deleteStaging
  const svc = new ModelsService({ modelsDir, relicProjectRoot: tmp });
  await svc.deleteModelSource('demo');
  const exists = await fsp.stat(source).catch(() => null);
  assert.equal(exists, null);

  // Probar eliminación de modelo instalado con deleteInstalledModel y protección del activo
  const relicFolder = path.join(modelsDir, 'dummy_model');
  await fsp.mkdir(relicFolder, { recursive: true });
  const relicFile = path.join(relicFolder, 'dummy_model.relic');
  await fsp.writeFile(relicFile, buildMockRelicBuffer());

  const installedBefore = await svc.deleteInstalledModel('dummy_model');
  assert.equal(installedBefore.slug, 'dummy_model');
  const relicExists = await fsp.stat(relicFile).catch(() => null);
  assert.equal(relicExists, null);

  await fsp.rm(tmp, { recursive: true, force: true });
});

test('Fase 7 - detectHardwareProfile() incluye recommendedTier/limitations y POST /v1/system/benchmark devuelve métricas válidas', async () => {
  const lowHw = detectHardwareProfile({
    cpuModel: 'Intel(R) Core(TM) i3-10100 CPU',
    logicalCores: 4,
    totalMemBytes: 4 * 1024 ** 3,
    freeMemBytes: 1.5 * 1024 ** 3,
    avx2: true,
  });
  assert.equal(lowHw.recommendedTier, 'low_4gb');
  assert.equal(lowHw.recommendedQuant, 'q4_0_4x4');
  assert.equal(lowHw.recommendedModelSlug, 'qwen2.5-coder-0.5b-instruct');
  assert.ok(Array.isArray(lowHw.limitations) && lowHw.limitations.length >= 1);
  assert.ok(lowHw.limitations.some((l) => /secuencial/i.test(l) && /documentos/i.test(l)));

  const midHw = detectHardwareProfile({
    cpuModel: 'AMD Ryzen 5 5600',
    logicalCores: 8,
    totalMemBytes: 8 * 1024 ** 3,
    freeMemBytes: 5 * 1024 ** 3,
    avx2: true,
  });
  assert.equal(midHw.recommendedTier, 'mid_8gb');
  assert.equal(midHw.recommendedQuant, 'q4_0_4x4');
  assert.deepEqual(midHw.limitations, []);

  const highHw = detectHardwareProfile({
    cpuModel: 'AMD Ryzen 7 7840HS',
    logicalCores: 16,
    totalMemBytes: 16 * 1024 ** 3,
    freeMemBytes: 11 * 1024 ** 3,
    avx2: true,
  });
  assert.equal(highHw.recommendedTier, 'high_16gb_plus');
  assert.equal(highHw.recommendedModelSlug, 'qwen2.5-coder-3b-instruct');

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'relic-bench-'));
  const mockEngine = http.createServer((req, res) => {
    if (req.url === '/v1/chat/completions' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: 'OK benchmark listo.' } }],
          usage: { completion_tokens: 12 },
          timings: { prompt_ms: 42, predicted_n: 12, predicted_per_second: 19.5 },
        })
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => mockEngine.listen(0, '127.0.0.1', r));
  const engPort = mockEngine.address().port;

  try {
    const sessionStore = new SessionModel(path.join(tmpDir, 'sessions.json'), '');
    const memoryStore = new MemoryModel(path.join(tmpDir, 'mem.json'));
    await sessionStore.init();
    await memoryStore.init();

    const onlineSvc = new ModelsService({
      relicProjectRoot: tmpDir,
      modelsDir: path.join(tmpDir, 'models'),
      relicEngineBaseUrl: `http://127.0.0.1:${engPort}`,
    });
    const routerOnline = createRouter({
      sessionStore,
      relicMemoryStore: memoryStore,
      modelsService: onlineSvc,
      mcpClient: null,
      allTools: [],
      executeTool: async () => ({}),
      quarantineDir: tmpDir,
      defaultSystemPrompt: '',
      relicEngineUrl: `http://127.0.0.1:${engPort}/v1/chat/completions`,
    });
    const mockCp = http.createServer((req, res) => {
      if (req.url === '/api/auth/me') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'usr_bench_admin', role: 'admin', email: 'bench@test.local' } }));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    const prevCpUrl = process.env.CONTROL_PLANE_URL;
    await new Promise((r) => mockCp.listen(0, '127.0.0.1', r));
    process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${mockCp.address().port}`;
    const srvOnline = http.createServer(routerOnline);
    let srvOffline = null;
    try {
      await new Promise((r) => srvOnline.listen(0, '127.0.0.1', r));
      const portOnline = srvOnline.address().port;

      const resOnline = await fetch(`http://127.0.0.1:${portOnline}/v1/system/benchmark`, {
        method: 'POST',
        headers: { Authorization: 'Bearer bench-admin-token' },
      });
      assert.equal(resOnline.status, 200);
      const bodyOnline = await resOnline.json();
      assert.equal(bodyOnline.measured, true);
      assert.equal(bodyOnline.tokPerSec, 19.5);
      assert.equal(bodyOnline.ttftMs, 42);
      assert.ok(['low_4gb', 'mid_8gb', 'high_16gb_plus'].includes(bodyOnline.recommendedTier));

      // Offline fallback check
      const offlineSvc = new ModelsService({
        relicProjectRoot: tmpDir,
        modelsDir: path.join(tmpDir, 'models'),
        relicEngineBaseUrl: 'http://127.0.0.1:59991',
      });
      const routerOffline = createRouter({
        sessionStore,
        relicMemoryStore: memoryStore,
        modelsService: offlineSvc,
        mcpClient: null,
        allTools: [],
        executeTool: async () => ({}),
        quarantineDir: tmpDir,
        defaultSystemPrompt: '',
        relicEngineUrl: 'http://127.0.0.1:59991/v1/chat/completions',
      });
      srvOffline = http.createServer(routerOffline);
      await new Promise((r) => srvOffline.listen(0, '127.0.0.1', r));
      const portOffline = srvOffline.address().port;

      const resOffline = await fetch(`http://127.0.0.1:${portOffline}/v1/system/benchmark`, {
        method: 'POST',
        headers: { Authorization: 'Bearer bench-admin-token' },
      });
      assert.equal(resOffline.status, 200);
      const bodyOffline = await resOffline.json();
      assert.equal(bodyOffline.measured, false);
      assert.ok(bodyOffline.tokPerSec > 0);
      assert.ok(bodyOffline.ttftMs > 0);
    } finally {
      if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
      else process.env.CONTROL_PLANE_URL = prevCpUrl;
      srvOnline.closeAllConnections?.();
      srvOnline.close();
      srvOffline?.closeAllConnections?.();
      srvOffline?.close();
      mockCp.closeAllConnections?.();
      mockCp.close();
    }
  } finally {
    mockEngine.close();
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});
