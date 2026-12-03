import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Readable } from 'node:stream';
import { createRouter } from '../routes/router.mjs';
import { TokenUsageTracker, tokenUsageTracker } from '../services/tokenUsageTracker.mjs';
import { ChatOrchestratorService } from '../services/ChatOrchestratorService.mjs';
import { SessionModel } from '../models/SessionModel.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';
import { ModelsService } from '../services/modelsService.mjs';

function createMockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    chunks: [],
    writableEnded: false,
    setHeader(key, val) {
      this.headers[key.toLowerCase()] = val;
    },
    writeHead(code, hdrs) {
      this.statusCode = code;
      if (hdrs) Object.entries(hdrs).forEach(([k, v]) => { this.headers[k.toLowerCase()] = v; });
    },
    write(chunk) {
      this.chunks.push(String(chunk));
      this.body += String(chunk);
    },
    end(chunk) {
      if (chunk) {
        this.chunks.push(String(chunk));
        this.body += String(chunk);
      }
      this.writableEnded = true;
    },
    on() {},
    off() {},
  };
}

function createJsonRequest(method, url, bodyObj = null, headers = {}) {
  const raw = bodyObj !== null ? JSON.stringify(bodyObj) : '';
  const stream = Readable.from(raw ? [Buffer.from(raw)] : []);
  stream.method = method;
  stream.url = url;
  stream.headers = { host: 'localhost', 'content-type': 'application/json', ...headers };
  return stream;
}

test('Router - requireAdminRole en POST /v1/models/activate (401, 403, 200) y filtrado GET /v1/models', async (t) => {
  const mockControlPlane = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    if (req.url === '/api/auth/me') {
      if (auth === 'Bearer admin-token') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'u_admin', role: 'admin' } }));
        return;
      }
      if (auth === 'Bearer user-token') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'u_user', role: 'user' } }));
        return;
      }
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    if (req.url === '/api/models/published') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ models: [{ id: 'model-published', slug: 'model-published' }] }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockControlPlane.listen(0, '127.0.0.1', resolve));
  const { port } = mockControlPlane.address();
  const prevCpUrl = process.env.CONTROL_PLANE_URL;
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${port}`;

  t.after(() => {
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
    mockControlPlane.close();
  });

  const mockModelsService = {
    modelsDir: path.join(os.tmpdir(), 'relic-test-models'),
    async activateModel({ modelId }) {
      return { ok: true, activeModelId: modelId };
    },
    async getOverview() {
      return {
        installed: [
          { id: 'model-published', slug: 'model-published' },
          { id: 'model-private', slug: 'model-private' },
        ],
      };
    },
  };

  const router = createRouter({
    sessionStore: new SessionModel(path.join(os.tmpdir(), `sess_${Date.now()}.json`), 'sys'),
    relicMemoryStore: new MemoryModel(path.join(os.tmpdir(), `mem_${Date.now()}.json`)),
    modelsService: mockModelsService,
    mcpClient: { isAvailable: () => false, getTools: () => [] },
    allTools: [],
  });

  // 1. Sin token -> 401
  const resNoAuth = createMockResponse();
  await router(createJsonRequest('POST', '/v1/models/activate', { modelId: 'm1' }), resNoAuth);
  assert.equal(resNoAuth.statusCode, 401);

  // 2. Token usuario normal -> 403
  const resUser = createMockResponse();
  await router(
    createJsonRequest('POST', '/v1/models/activate', { modelId: 'm1' }, { authorization: 'Bearer user-token' }),
    resUser
  );
  assert.equal(resUser.statusCode, 403);

  // 3. Token admin -> 200
  const resAdmin = createMockResponse();
  await router(
    createJsonRequest('POST', '/v1/models/activate', { modelId: 'm1' }, { authorization: 'Bearer admin-token' }),
    resAdmin
  );
  assert.equal(resAdmin.statusCode, 200);
  assert.equal(JSON.parse(resAdmin.body).activeModelId, 'm1');

  // 4. GET /v1/models con token non-admin filtra por /api/models/published
  const resModelsUser = createMockResponse();
  await router(
    createJsonRequest('GET', '/v1/models', null, { authorization: 'Bearer user-token' }),
    resModelsUser
  );
  assert.equal(resModelsUser.statusCode, 200);
  const userOverview = JSON.parse(resModelsUser.body);
  assert.deepEqual(userOverview.installed.map((m) => m.id), ['model-published']);
});

test('TokenUsageTracker - recordInference acumula usageByUser en memoria sin persistencia en disco y registra console.warn si Control Plane falla', async (t) => {
  const tracker = new TokenUsageTracker();

  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));

  const mockCp = http.createServer((req, res) => {
    res.writeHead(500);
    res.end('fail');
  });
  await new Promise((resolve) => mockCp.listen(0, '127.0.0.1', resolve));
  const { port } = mockCp.address();
  const prevCpUrl = process.env.CONTROL_PLANE_URL;
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${port}`;

  t.after(() => {
    console.warn = origWarn;
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
    mockCp.close();
  });

  tracker.recordInference({
    modelId: 'relic-1.5b',
    promptTokens: 100,
    completionTokens: 50,
    durationMs: 500,
    userId: 'user-42',
    authHeader: 'Bearer tok-42',
  });

  const snap = tracker.recordInference({
    modelId: 'relic-1.5b',
    promptTokens: 20,
    completionTokens: 30,
    durationMs: 250,
    userId: 'user-42',
  });

  assert.deepEqual(snap.usageByUser['user-42'], {
    requests: 2,
    promptTokens: 120,
    completionTokens: 80,
    totalTokens: 200,
  });

  // Sin persistencia local en disco: una nueva instancia comienza vacía
  const trackerFresh = new TokenUsageTracker();
  assert.equal(trackerFresh.getSnapshot().usageByUser['user-42'], undefined);
  assert.equal(trackerFresh.getSnapshot().totalRequests, 0);

  // Esperar un tick para que el fetch async registre console.warn
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(warnings.some((w) => w.includes('HTTP 500')));
});

test('ChatOrchestratorService - _fetchUserConfig cachea por 10s y aplica overrides por usuario', async (t) => {
  let configCalls = 0;
  const mockFetch = async (url) => {
    if (String(url).endsWith('/api/user/config')) {
      configCalls += 1;
      return {
        ok: true,
        async json() {
          return {
            role: 'user',
            enableRelicAgent: false,
            systemPrompt: 'Custom user prompt',
            maxTokens: 256,
          };
        },
      };
    }
    return {
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      async json() {
        return { choices: [{ message: { content: '{"action":"ping","slots":{}}' } }] };
      },
    };
  };

  const prevUsage = tokenUsageTracker.getSnapshot().totalRequests;
  const orchestrator = new ChatOrchestratorService({
    sessionStore: new SessionModel(path.join(os.tmpdir(), `orch_sess_${Date.now()}.json`), 'sys'),
    memoryStore: new MemoryModel(path.join(os.tmpdir(), `orch_mem_${Date.now()}.json`)),
    fetchClient: mockFetch,
  });

  const cfg1 = await orchestrator._fetchUserConfig('Bearer user-abc');
  const cfg2 = await orchestrator._fetchUserConfig('Bearer user-abc');
  assert.equal(configCalls, 1);
  assert.equal(cfg1.systemPrompt, 'Custom user prompt');
  assert.equal(cfg2.maxTokens, 256);

  const res = createMockResponse();
  await orchestrator.routeToRelicCore(
    res,
    'extrae rir',
    null,
    { userId: 'u_rir' },
    'http://127.0.0.1:8080/v1/chat/completions',
    { userId: 'u_rir', authHeader: null }
  );

  const afterSnap = tokenUsageTracker.getSnapshot();
  assert.ok(afterSnap.totalRequests >= prevUsage + 1);
  assert.ok((afterSnap.usageByUser['u_rir']?.requests || 0) >= 1);
});

test('modelsController - handleGetModelsOverview lee pubData.enabledModels y requireAdminRole normaliza role', async (t) => {
  const mockCp = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    if (req.url === '/api/auth/me') {
      if (auth === 'Bearer admin-upper') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'u_a', role: 'Admin' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ user: { id: 'u_u', role: 'USER' } }));
      return;
    }
    if (req.url === '/api/models/published') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ enabledModels: ['model-alpha'] }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockCp.listen(0, '127.0.0.1', resolve));
  const { port } = mockCp.address();
  const prevCpUrl = process.env.CONTROL_PLANE_URL;
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${port}`;
  t.after(() => {
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
    mockCp.close();
  });

  const router = createRouter({
    sessionStore: new SessionModel(path.join(os.tmpdir(), `sess_em_${Date.now()}.json`), 'sys'),
    relicMemoryStore: new MemoryModel(path.join(os.tmpdir(), `mem_em_${Date.now()}.json`)),
    modelsService: {
      modelsDir: path.join(os.tmpdir(), 'relic-test-models-em'),
      async activateModel({ modelId }) { return { ok: true, activeModelId: modelId }; },
      async getOverview() {
        return {
          installed: [
            { id: 'model-alpha', slug: 'model-alpha' },
            { id: 'model-beta', slug: 'model-beta' },
          ],
        };
      },
    },
    mcpClient: { isAvailable: () => false, getTools: () => [] },
    allTools: [],
  });

  const resAdmin = createMockResponse();
  await router(
    createJsonRequest('POST', '/v1/models/activate', { modelId: 'model-alpha' }, { authorization: 'Bearer admin-upper' }),
    resAdmin
  );
  assert.equal(resAdmin.statusCode, 200);

  const resOverview = createMockResponse();
  await router(
    createJsonRequest('GET', '/v1/models', null, { authorization: 'Bearer user-token' }),
    resOverview
  );
  assert.equal(resOverview.statusCode, 200);
  const overview = JSON.parse(resOverview.body);
  assert.deepEqual(overview.installed.map((m) => m.id), ['model-alpha']);
});

test('ChatOrchestratorService.dispatch() devuelve 409 si enabledModels está vacío o no hay modelo activo (incluso para "hola")', async () => {
  let publishedCalls = 0;
  const mockFetch = async (url) => {
    if (String(url).endsWith('/api/user/config')) {
      return {
        ok: true,
        async json() {
          return { role: 'user', enableRelicAgent: true };
        },
      };
    }
    if (String(url).endsWith('/api/models/published')) {
      publishedCalls += 1;
      return {
        ok: true,
        async json() {
          return { enabledModels: [] };
        },
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  // Caso 1: enabledModels vacío para usuario no-admin con prompt "hola"
  const orchEmptyPub = new ChatOrchestratorService({
    sessionStore: new SessionModel(path.join(os.tmpdir(), `orch_gate1_${Date.now()}.json`), 'sys'),
    memoryStore: new MemoryModel(path.join(os.tmpdir(), `mem_gate1_${Date.now()}.json`)),
    modelsService: {
      async getOverview() {
        return {
          activeModelId: 'model-alpha',
          installed: [{ id: 'model-alpha', slug: 'model-alpha' }],
          engine: { online: true },
        };
      },
    },
    fetchClient: mockFetch,
  });

  const res1 = createMockResponse();
  await orchEmptyPub.dispatch({
    req: { headers: { authorization: 'Bearer tok-user-gate' } },
    res: res1,
    payload: { prompt: 'hola', enableRelicAgent: true },
  });
  assert.equal(res1.statusCode, 409);
  assert.equal(JSON.parse(res1.body).error, 'No hay ningún modelo activo o habilitado por el administrador.');
  assert.equal(publishedCalls, 1);

  // Verificar cache de 10s en _fetchPublishedModels
  const res1Cached = createMockResponse();
  await orchEmptyPub.dispatch({
    req: { headers: { authorization: 'Bearer tok-user-gate' } },
    res: res1Cached,
    payload: { prompt: 'hola', enableRelicAgent: true },
  });
  assert.equal(res1Cached.statusCode, 409);
  assert.equal(publishedCalls, 1);

  // Caso 2: no hay modelo activo instalado (even for "hola")
  const orchNoModel = new ChatOrchestratorService({
    sessionStore: new SessionModel(path.join(os.tmpdir(), `orch_gate2_${Date.now()}.json`), 'sys'),
    memoryStore: new MemoryModel(path.join(os.tmpdir(), `mem_gate2_${Date.now()}.json`)),
    modelsService: {
      async getOverview() {
        return { activeModelId: null, installed: [], engine: { online: false } };
      },
    },
    fetchClient: mockFetch,
  });

  const res2 = createMockResponse();
  await orchNoModel.dispatch({
    req: { headers: {} },
    res: res2,
    payload: { prompt: 'hola', enableRelicAgent: true },
  });
  assert.equal(res2.statusCode, 409);
  assert.equal(JSON.parse(res2.body).error, 'No hay ningún modelo activo o habilitado por el administrador.');
});

test('Router - requireAdminRole en GET /v1/models/browse y POST /v1/models/analyze (401 y 403)', async (t) => {
  const mockControlPlane = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    if (req.url === '/api/auth/me') {
      if (auth === 'Bearer user-token') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'u_user', role: 'user' } }));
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
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${port}`;

  t.after(() => {
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
    mockControlPlane.close();
  });

  const router = createRouter({
    sessionStore: new SessionModel(path.join(os.tmpdir(), `sess_browse_${Date.now()}.json`), 'sys'),
    relicMemoryStore: new MemoryModel(path.join(os.tmpdir(), `mem_browse_${Date.now()}.json`)),
    modelsService: {},
    mcpClient: { isAvailable: () => false, getTools: () => [] },
    allTools: [],
  });

  const resBrowseNoAuth = createMockResponse();
  await router(createJsonRequest('GET', '/v1/models/browse'), resBrowseNoAuth);
  assert.equal(resBrowseNoAuth.statusCode, 401);

  const resBrowseUser = createMockResponse();
  await router(
    createJsonRequest('GET', '/v1/models/browse', null, { authorization: 'Bearer user-token' }),
    resBrowseUser
  );
  assert.equal(resBrowseUser.statusCode, 403);

  const resAnalyzeNoAuth = createMockResponse();
  await router(createJsonRequest('POST', '/v1/models/analyze', { source: 'test' }), resAnalyzeNoAuth);
  assert.equal(resAnalyzeNoAuth.statusCode, 401);

  const resAnalyzeUser = createMockResponse();
  await router(
    createJsonRequest('POST', '/v1/models/analyze', { source: 'test' }, { authorization: 'Bearer user-token' }),
    resAnalyzeUser
  );
  assert.equal(resAnalyzeUser.statusCode, 403);
});

test('ModelsService & Router - browseModels y GET /v1/models/browse?root=/etc rechazan con 403 ERR_ROOT_FORBIDDEN', async (t) => {
  const tmpModelsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relic-allowlist-models-'));
  const tmpAllowedExtra = fs.mkdtempSync(path.join(os.tmpdir(), 'relic-allowlist-extra-'));
  const prevAllowedRoots = process.env.ALLOWED_MODEL_ROOTS;
  const prevCpUrl = process.env.CONTROL_PLANE_URL;
  delete process.env.ALLOWED_MODEL_ROOTS;

  const mockControlPlane = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    if (req.url === '/api/auth/me' && auth === 'Bearer admin-token') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ user: { id: 'u_admin', role: 'admin' } }));
      return;
    }
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'unauthorized' }));
  });

  await new Promise((resolve) => mockControlPlane.listen(0, '127.0.0.1', resolve));
  const { port } = mockControlPlane.address();
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${port}`;

  t.after(() => {
    if (prevAllowedRoots === undefined) delete process.env.ALLOWED_MODEL_ROOTS;
    else process.env.ALLOWED_MODEL_ROOTS = prevAllowedRoots;
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
    mockControlPlane.close();
    fs.rmSync(tmpModelsDir, { recursive: true, force: true });
    fs.rmSync(tmpAllowedExtra, { recursive: true, force: true });
  });

  const modelsService = new ModelsService({
    modelsDir: tmpModelsDir,
    fetchImpl: async () => ({ ok: false }),
  });

  // 1. Direct ModelsService.browseModels('', '/etc') -> 403 ERR_ROOT_FORBIDDEN
  await assert.rejects(
    () => modelsService.browseModels('', '/etc'),
    (err) => err.httpStatus === 403 && err.code === 'ERR_ROOT_FORBIDDEN'
  );

  // 2. Direct ModelsService.analyzeTarget('', '/etc') -> 403 ERR_ROOT_FORBIDDEN
  await assert.rejects(
    () => modelsService.analyzeTarget('', '/etc'),
    (err) => err.httpStatus === 403 && err.code === 'ERR_ROOT_FORBIDDEN'
  );

  // 3. GET /v1/models/browse?root=/etc con token admin -> 403 ERR_ROOT_FORBIDDEN
  const router = createRouter({
    sessionStore: new SessionModel(path.join(os.tmpdir(), `sess_root_${Date.now()}.json`), 'sys'),
    relicMemoryStore: new MemoryModel(path.join(os.tmpdir(), `mem_root_${Date.now()}.json`)),
    modelsService,
    mcpClient: { isAvailable: () => false, getTools: () => [] },
    allTools: [],
  });

  const resBrowseForbidden = createMockResponse();
  await router(
    createJsonRequest('GET', '/v1/models/browse?root=/etc', null, { authorization: 'Bearer admin-token' }),
    resBrowseForbidden
  );
  assert.equal(resBrowseForbidden.statusCode, 403);
  const bodyForbidden = JSON.parse(resBrowseForbidden.body);
  assert.equal(bodyForbidden.error?.code, 'ERR_ROOT_FORBIDDEN');

  // 4. ALLOWED_MODEL_ROOTS permite raíz adicional explícita (ignorando directorios inexistentes)
  process.env.ALLOWED_MODEL_ROOTS = `/nonexistent_relic_root_xyz, ${tmpAllowedExtra}`;
  const resBrowseAllowed = createMockResponse();
  await router(
    createJsonRequest(
      'GET',
      `/v1/models/browse?root=${encodeURIComponent(tmpAllowedExtra)}`,
      null,
      { authorization: 'Bearer admin-token' }
    ),
    resBrowseAllowed
  );
  assert.equal(resBrowseAllowed.statusCode, 200);
});

test('ChatOrchestratorService.dispatch() devuelve 402 cuando ENABLE_CLOUD_BILLING=true y /api/user/quota/check responde 402 (y 429 en rate limit)', async (t) => {
  const prevCloudBilling = process.env.ENABLE_CLOUD_BILLING;
  process.env.ENABLE_CLOUD_BILLING = 'true';
  t.after(() => {
    if (prevCloudBilling === undefined) delete process.env.ENABLE_CLOUD_BILLING;
    else process.env.ENABLE_CLOUD_BILLING = prevCloudBilling;
  });

  let quotaStatus = 402;
  const quotaCalls = [];

  const mockFetch = async (url, opts = {}) => {
    const target = String(url);
    if (target.endsWith('/api/user/config')) {
      return {
        ok: true,
        async json() {
          return { role: 'user', enableRelicAgent: true, maxTokens: 768 };
        },
      };
    }
    if (target.endsWith('/api/models/published')) {
      return {
        ok: true,
        async json() {
          return { enabledModels: ['model-alpha'] };
        },
      };
    }
    if (target.endsWith('/api/user/quota/check')) {
      quotaCalls.push({
        method: opts.method,
        headers: opts.headers,
        body: opts.body ? JSON.parse(opts.body) : null,
      });
      return {
        ok: false,
        status: quotaStatus,
        async json() {
          return quotaStatus === 402
            ? { error: 'quota_exceeded' }
            : { error: 'rate_limit_exceeded' };
        },
      };
    }
    throw new Error(`Unexpected fetch during quota rejection: ${url}`);
  };

  const orchestrator = new ChatOrchestratorService({
    sessionStore: new SessionModel(path.join(os.tmpdir(), `orch_quota_${Date.now()}.json`), 'sys'),
    memoryStore: new MemoryModel(path.join(os.tmpdir(), `mem_quota_${Date.now()}.json`)),
    modelsService: {
      async getOverview() {
        return {
          activeModelId: 'model-alpha',
          installed: [{ id: 'model-alpha', slug: 'model-alpha' }],
          engine: { online: true },
        };
      },
    },
    fetchClient: mockFetch,
  });

  // Caso 402: cuota agotada / plan inactivo
  const res402 = createMockResponse();
  await orchestrator.dispatch({
    req: { headers: { authorization: 'Bearer tok-user-quota' } },
    res: res402,
    payload: { prompt: 'Explica brevemente qué es QUIC', model: 'model-alpha' },
  });
  assert.equal(res402.statusCode, 402);
  assert.deepEqual(JSON.parse(res402.body), { error: 'Cuota de tokens agotada o plan inactivo.' });
  assert.equal(quotaCalls.length, 1);
  assert.equal(quotaCalls[0].method, 'POST');
  assert.equal(quotaCalls[0].headers.Authorization, 'Bearer tok-user-quota');
  assert.deepEqual(quotaCalls[0].body, { estimatedMaxTokens: 768 });

  // Caso 429: rate limit en Control Plane
  quotaStatus = 429;
  const res429 = createMockResponse();
  await orchestrator.dispatch({
    req: { headers: { authorization: 'Bearer tok-user-quota' } },
    res: res429,
    payload: { prompt: 'Segunda consulta', model: 'model-alpha', max_tokens: 256 },
  });
  assert.equal(res429.statusCode, 429);
  assert.equal(quotaCalls.length, 2);
  assert.deepEqual(quotaCalls[1].body, { estimatedMaxTokens: 256 });
});
