import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRouter } from '../routes/router.mjs';
import { SessionModel } from '../models/SessionModel.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';
import { clearSessionAuthCache } from '../controllers/sessionController.mjs';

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

function setupRouter({ mcpInitialized = false, modelsService = null } = {}) {
  const sessionStore = new SessionModel('./data/test_router_sessions.json', 'Prompt base');
  const relicMemoryStore = new MemoryModel('./data/test_router_memory.json');
  const mcpClient = { isAvailable: () => mcpInitialized, isInitialized: mcpInitialized, getTools: () => [] };
  const allTools = [{ function: { name: 'test_tool' } }];
  const executeTool = async (name) => ({ content: [{ type: 'text', text: `Ejecutado ${name}` }], isError: false });
  const defaultModelsService = modelsService || {
    modelsDir: './models',
    getOverview: async () => ({
      activeModelId: 'relic-local-test',
      enabledModels: ['relic-local-test'],
      installed: [{ id: 'relic-local-test', name: 'relic-local-test', origin: 'local', provider: 'relic_local', enabled: true, installed: true }],
      models: [{ id: 'relic-local-test', name: 'relic-local-test', origin: 'local', provider: 'relic_local', enabled: true, installed: true }],
    }),
  };

  const router = createRouter({
    sessionStore,
    relicMemoryStore,
    slotPersistence: null,
    modelsService: defaultModelsService,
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

function createJsonReq(method, url, bodyObj = null, headers = {}) {
  const payload = bodyObj !== null ? JSON.stringify(bodyObj) : '';
  return {
    method,
    url,
    headers: { 'content-type': 'application/json', ...headers },
    on(event, cb) {
      if (event === 'data' && payload) cb(payload);
      if (event === 'end') cb();
    },
  };
}

test('Router - CRUD de sesiones (/v1/sessions) con JWT obligatorio, cache 10s y aislamiento por propietario', async (t) => {
  clearSessionAuthCache();
  let authMeCalls = 0;
  const mockControlPlane = http.createServer((req, res) => {
    if (req.url === '/api/auth/me') {
      authMeCalls += 1;
      const auth = req.headers.authorization || '';
      if (auth === 'Bearer alice-token') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'usr_alice', role: 'user', email: 'alice@test.local' } }));
        return;
      }
      if (auth === 'Bearer bob-token') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'usr_bob', role: 'user', email: 'bob@test.local' } }));
        return;
      }
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockControlPlane.listen(0, '127.0.0.1', resolve));
  const { port } = mockControlPlane.address();
  const prevCpUrl = process.env.CONTROL_PLANE_URL;
  const prevUnauth = process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${port}`;
  delete process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;

  t.after(() => {
    clearSessionAuthCache();
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
    if (prevUnauth === undefined) delete process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;
    else process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST = prevUnauth;
    mockControlPlane.close();
  });

  const { router, sessionStore } = setupRouter();
  const created = sessionStore.create({ title: 'Sesión Primaria', ownerId: 'usr_alice' });

  // 0. Sin token o con x-user-id falsificado sin Bearer => 401
  const resNoAuth = createMockResponse();
  await router({ method: 'GET', url: '/v1/sessions', headers: { 'x-user-id': 'usr_alice' } }, resNoAuth);
  assert.equal(resNoAuth.statusCode, 401);

  const resBadAuth = createMockResponse();
  await router({ method: 'GET', url: '/v1/sessions', headers: { authorization: 'Bearer invalid-tok' } }, resBadAuth);
  assert.equal(resBadAuth.statusCode, 401);

  // 1. GET lista autenticado como Alice (ignora x-user-id: usr_bob)
  const resList = createMockResponse();
  await router({
    method: 'GET',
    url: '/v1/sessions',
    headers: { authorization: 'Bearer alice-token', 'x-user-id': 'usr_bob' },
  }, resList);
  assert.equal(resList.statusCode, 200);
  const list = JSON.parse(resList.body);
  assert.ok(list.some((s) => s.id === created.id));

  // 2. GET individual como Alice + verificación de cache 10s
  const resGet = createMockResponse();
  await router({ method: 'GET', url: `/v1/sessions/${created.id}`, headers: { authorization: 'Bearer alice-token' } }, resGet);
  assert.equal(resGet.statusCode, 200);
  const session = JSON.parse(resGet.body);
  assert.equal(session.id, created.id);
  const callsAfterAlice = authMeCalls;

  const resGetCached = createMockResponse();
  await router({ method: 'GET', url: `/v1/sessions/${created.id}`, headers: { authorization: 'Bearer alice-token' } }, resGetCached);
  assert.equal(resGetCached.statusCode, 200);
  assert.equal(authMeCalls, callsAfterAlice);

  // 3. GET inexistente => 404
  const res404 = createMockResponse();
  await router({ method: 'GET', url: '/v1/sessions/id_desconocido', headers: { authorization: 'Bearer alice-token' } }, res404);
  assert.equal(res404.statusCode, 404);

  // 4. Bob no puede leer, renombrar, agregar mensajes ni borrar sesión de Alice (404)
  const resBobGet = createMockResponse();
  await router({
    method: 'GET',
    url: `/v1/sessions/${created.id}`,
    headers: { authorization: 'Bearer bob-token', 'x-user-id': 'usr_alice' },
  }, resBobGet);
  assert.equal(resBobGet.statusCode, 404);

  const resBobPatch = createMockResponse();
  await router(
    createJsonReq('PATCH', `/v1/sessions/${created.id}`, { title: 'Hacked' }, { authorization: 'Bearer bob-token' }),
    resBobPatch
  );
  assert.equal(resBobPatch.statusCode, 404);

  const resBobMsg = createMockResponse();
  await router(
    createJsonReq('POST', `/v1/sessions/${created.id}/messages`, { role: 'user', content: 'hi' }, { authorization: 'Bearer bob-token' }),
    resBobMsg
  );
  assert.equal(resBobMsg.statusCode, 404);

  const resBobDel = createMockResponse();
  await router({ method: 'DELETE', url: `/v1/sessions/${created.id}`, headers: { authorization: 'Bearer bob-token' } }, resBobDel);
  assert.equal(resBobDel.statusCode, 404);

  // 5. Alice sí puede renombrar y eliminar su sesión
  const resAlicePatch = createMockResponse();
  await router(
    createJsonReq('PATCH', `/v1/sessions/${created.id}`, { title: 'Sesión Renombrada' }, { authorization: 'Bearer alice-token' }),
    resAlicePatch
  );
  assert.equal(resAlicePatch.statusCode, 200);
  assert.equal(JSON.parse(resAlicePatch.body).title, 'Sesión Renombrada');

  const resAliceDel = createMockResponse();
  await router({ method: 'DELETE', url: `/v1/sessions/${created.id}`, headers: { authorization: 'Bearer alice-token' } }, resAliceDel);
  assert.equal(resAliceDel.statusCode, 204);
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

test('Router - POST /v1/chat/completions opera autónomamente si motor C está inactivo', async (t) => {
  const origFetch = globalThis.fetch;
  const origCp = process.env.CONTROL_PLANE_URL;
  process.env.CONTROL_PLANE_URL = 'http://127.0.0.1:4199';
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/api/auth/me')) {
      return { ok: true, status: 200, json: async () => ({ user: { id: 'usr_chat_test', role: 'user', email: 'chat@test.local' } }) };
    }
    if (u.includes('/api/internal/chat-preflight')) {
      return { ok: false, status: 404, json: async () => ({}) };
    }
    if (u.endsWith('/api/user/quota/check')) {
      return { ok: true, status: 200, json: async () => ({ allowed: true }) };
    }
    if (u.endsWith('/api/user/config')) {
      return { ok: true, status: 200, json: async () => ({ role: 'user', enableRelicAgent: true }) };
    }
    if (u.endsWith('/api/models/published')) {
      return { ok: true, status: 200, json: async () => ({ enabledModels: ['relic-local-test'] }) };
    }
    if (u.endsWith('/api/skills')) {
      return { ok: true, status: 200, json: async () => ({ skills: [] }) };
    }
    throw new Error(`ECONNREFUSED ${u}`);
  };
  t.after(() => {
    globalThis.fetch = origFetch;
    if (origCp === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = origCp;
  });

  const { router, sessionStore } = setupRouter();
  t.after(() => sessionStore.close());
  const session = sessionStore.create({ title: 'Nueva Sesión', ownerId: 'usr_chat_test' });

  const payload = JSON.stringify({
    session_id: session.id,
    messages: [{ role: 'user', content: 'auditar puertos powershell' }],
  });

  const req = {
    method: 'POST',
    url: '/v1/chat/completions',
    headers: { 'content-type': 'application/json', authorization: 'Bearer chat-test-token' },
    on(event, cb) {
      if (event === 'data') cb(payload);
      if (event === 'end') cb();
    }
  };

  const chunks = [];
  let resolveEnd;
  const ended = new Promise((r) => { resolveEnd = r; });
  const res = {
    statusCode: 200,
    headers: {},
    headersSent: false,
    writableEnded: false,
    on() {},
    once() {},
    removeListener() {},
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    writeHead(code) { this.statusCode = code; this.headersSent = true; },
    write(chunk) { chunks.push(chunk); return true; },
    end(chunk) {
      if (chunk) chunks.push(chunk);
      this.writableEnded = true;
      resolveEnd();
    }
  };

  await router(req, res);
  await Promise.race([ended, new Promise((r) => setTimeout(r, 8000))]);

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

  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/api/auth/me')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'usr_tel_test', role: 'user', email: 'tel@test.local' } }),
      };
    }
    return {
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
    };
  };

  const { router } = setupRouter();
  const res = createMockResponse();
  await router({ method: 'GET', url: '/v1/telemetry/services', headers: { authorization: 'Bearer tel-test-token' } }, res);
  assert.equal(res.statusCode, 200);
  const data = JSON.parse(res.body);
  assert.equal(data.relicEngine.vramMb, 2048);
  assert.equal(data.relicEngine.queueDepth, 3);
  assert.equal(data.relicEngine.slotsBusy, 2);
  assert.equal(data.relicEngine.slotsTotal, 4);
  assert.equal(data.relicEngine.tokPerSec, 24.5);
});
