import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouter } from '../routes/router.mjs';
import { SessionModel } from '../models/SessionModel.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';

function createMockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(key, val) { this.headers[key.toLowerCase()] = val; },
    writeHead(code, hdrs) {
      this.statusCode = code;
      if (hdrs) Object.entries(hdrs).forEach(([k, v]) => this.headers[k.toLowerCase()] = v);
    },
    end(chunk) { this.body = chunk ? String(chunk) : ''; }
  };
}

function setupRouter({ mcpInitialized = false } = {}) {
  const sessionStore = new SessionModel('./data/test_router_sessions.json', 'Prompt base');
  const relicMemoryStore = new MemoryModel('./data/test_router_memory.json');
  const mcpClient = { isAvailable: () => mcpInitialized, isInitialized: mcpInitialized, getTools: () => [] };
  const allTools = [{ function: { name: 'test_tool' } }];
  const executeTool = async (name) => ({ content: [{ type: 'text', text: `Ejecutado ${name}` }], isError: false });

  const router = createRouter({
    sessionStore,
    relicMemoryStore,
    slotPersistence: null,
    mcpClient,
    allTools,
    executeTool,
    quarantineDir: './quarantine',
    defaultSystemPrompt: 'Prompt base',
    relicEngineUrl: 'http://127.0.0.1:59998',
    conversationalEngineUrl: 'http://127.0.0.1:59999'
  });

  return { router, sessionStore, relicMemoryStore };
}

test('Router - maneja preflight CORS OPTIONS y headers de seguridad', async () => {
  const { router } = setupRouter();
  const req = { method: 'OPTIONS', url: '/v1/sessions', headers: {} };
  const res = createMockResponse();

  await router(req, res);
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['access-control-allow-origin'], '*');
});

test('Router - GET /health devuelve telemetría y conteos correctos', async () => {
  const { router, sessionStore, relicMemoryStore } = setupRouter();
  sessionStore.create({ title: 'Sesión Diagnóstica' });
  await relicMemoryStore.add('Test', 'Conclusión diagnóstica');

  const req = { method: 'GET', url: '/health', headers: {} };
  const res = createMockResponse();

  await router(req, res);
  assert.equal(res.statusCode, 200);

  const data = JSON.parse(res.body);
  assert.equal(data.status, 'ok');
  assert.equal(data.sessionsCount, 1);
  assert.equal(data.memoriesCount, 1);
});

test('Router - CRUD de sesiones (/v1/sessions)', async () => {
  const { router, sessionStore } = setupRouter();
  const created = sessionStore.create({ title: 'Sesión Primaria' });

  // 1. GET lista
  const reqList = { method: 'GET', url: '/v1/sessions', headers: {} };
  const resList = createMockResponse();
  await router(reqList, resList);
  assert.equal(resList.statusCode, 200);
  const list = JSON.parse(resList.body);
  assert.ok(list.some(s => s.id === created.id));

  // 2. GET individual
  const reqGet = { method: 'GET', url: `/v1/sessions/${created.id}`, headers: {} };
  const resGet = createMockResponse();
  await router(reqGet, resGet);
  assert.equal(resGet.statusCode, 200);
  const session = JSON.parse(resGet.body);
  assert.equal(session.id, created.id);

  // 3. GET inexistente 404
  const req404 = { method: 'GET', url: '/v1/sessions/id_desconocido', headers: {} };
  const res404 = createMockResponse();
  await router(req404, res404);
  assert.equal(res404.statusCode, 404);
});

test('Router - ruta desconocida responde 404', async () => {
  const { router } = setupRouter();
  const req = { method: 'GET', url: '/ruta/inexistente', headers: {} };
  const res = createMockResponse();

  await router(req, res);
  assert.equal(res.statusCode, 404);
  const err = JSON.parse(res.body);
  assert.ok(err.error.toLowerCase().includes('no encontrado'));
});

test('Router - POST /v1/chat/completions opera autónomamente si motor C está inactivo', async () => {
  const { router, sessionStore } = setupRouter();
  const session = sessionStore.create({ title: 'Nueva Sesión' });

  const payload = JSON.stringify({
    session_id: session.id,
    messages: [{ role: 'user', content: 'auditar puertos powershell' }],
  });

  const req = {
    method: 'POST',
    url: '/v1/chat/completions',
    headers: { 'content-type': 'application/json' },
    on(event, cb) {
      if (event === 'data') cb(payload);
      if (event === 'end') cb();
    }
  };

  const chunks = [];
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    writeHead(code, hdrs) { this.statusCode = code; },
    write(chunk) { chunks.push(chunk); },
    end() {}
  };

  await router(req, res);
  await new Promise(r => setTimeout(r, 1800));

  const totalOutput = chunks.join('');
  assert.ok(totalOutput.includes('data: '));
  assert.ok(totalOutput.includes('[DONE]'));
  assert.ok(totalOutput.includes('RELIC'));
});

test('Router - GET /ready devuelve 200 si mcpClient.isInitialized es true', async () => {
  const { router } = setupRouter({ mcpInitialized: true });
  const req = { method: 'GET', url: '/ready', headers: {} };
  const res = createMockResponse();

  await router(req, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { status: 'ready' });
});

test('Router - GET /ready devuelve 200 si el motor responde /health y 503 sin URLs si no está listo', async (t) => {
  const origFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = origFetch; });

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ status: 'ok' }),
  });

  const { router } = setupRouter({ mcpInitialized: false });
  const resOk = createMockResponse();
  await router({ method: 'GET', url: '/ready', headers: {} }, resOk);
  assert.equal(resOk.statusCode, 200);
  assert.deepEqual(JSON.parse(resOk.body), { status: 'ready' });

  globalThis.fetch = async () => {
    throw new Error('ECONNREFUSED http://127.0.0.1:59998/health');
  };

  const resNotReady = createMockResponse();
  await router({ method: 'GET', url: '/ready', headers: {} }, resNotReady);
  assert.equal(resNotReady.statusCode, 503);
  assert.deepEqual(JSON.parse(resNotReady.body), { status: 'not_ready' });
  assert.equal(resNotReady.body.includes('59998'), false);
});

test('Router - GET /v1/telemetry/services reenvía vramMb, queueDepth, slotsBusy, slotsTotal y tokPerSec', async (t) => {
  const origFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = origFetch; });

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      model_loaded: true,
      warmed_up: true,
      active_model: 'relic-3b',
      vram_mb: 2048,
      queue_depth: 3,
      slots_busy: 2,
      slots_total: 4,
      decode_tok_s: 24.5,
    }),
  });

  const { router } = setupRouter();
  const res = createMockResponse();
  await router({ method: 'GET', url: '/v1/telemetry/services', headers: {} }, res);
  assert.equal(res.statusCode, 200);
  const data = JSON.parse(res.body);
  assert.equal(data.relicEngine.vramMb, 2048);
  assert.equal(data.relicEngine.queueDepth, 3);
  assert.equal(data.relicEngine.slotsBusy, 2);
  assert.equal(data.relicEngine.slotsTotal, 4);
  assert.equal(data.relicEngine.tokPerSec, 24.5);
});
