import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRouter } from '../routes/router.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';
import { clearSessionAuthCache } from '../controllers/sessionController.mjs';
import { clearGatewayKeyCache } from '../services/auth/gatewayKeyVerifier.mjs';
import { clearRbacPolicyCache } from '../services/auth/rbacPolicyGuard.mjs';
import { handleExecuteTool } from '../controllers/toolController.mjs';
import {
  handleListLocalByok,
  handleCreateLocalByok,
  handleDeleteLocalByok,
} from '../controllers/connectionController.mjs';
import {
  detectRequestTopology,
  isTrustedLoopbackRequest,
} from '../services/connection/requestTopologyDetector.mjs';
import { streamCloudChat } from '../services/providers/cloudChatStreamer.mjs';

function makeMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    chunks: [],
    headersSent: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = valToStr(v); },
    writeHead(code, hdrs) {
      this.statusCode = code;
      this.headersSent = true;
      if (hdrs) Object.entries(hdrs).forEach(([k, v]) => { this.headers[k.toLowerCase()] = valToStr(v); });
    },
    write(chunk) {
      if (chunk !== undefined && chunk !== null) this.chunks.push(String(chunk));
    },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) {
        this.body = String(chunk);
        this.chunks.push(this.body);
      }
      this.headersSent = true;
    },
  };
}

function valToStr(v) {
  return Array.isArray(v) ? v.join(', ') : String(v);
}

function makeReq(method, url, { body = null, headers = {}, remoteAddress = '127.0.0.1' } = {}) {
  const payload = body !== null ? JSON.stringify(body) : '';
  return {
    method,
    url,
    headers: {
      host: 'localhost:4000',
      ...(payload ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    socket: remoteAddress === null ? {} : { remoteAddress },
    on(event, cb) {
      if (event === 'data' && payload) cb(payload);
      if (event === 'end') cb();
    },
  };
}

function startMockControlPlane({ rbacLog = [] } = {}) {
  const server = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    if (req.url === '/api/auth/me') {
      if (auth === 'Bearer admin-jwt') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'usr_admin', role: 'admin' } }));
        return;
      }
      if (auth === 'Bearer alice-jwt') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'usr_alice', role: 'user' } }));
        return;
      }
      if (auth === 'Bearer bob-jwt') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'usr_bob', role: 'user' } }));
        return;
      }
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }

    if (req.url === '/api/internal/gateway-keys/verify' && req.method === 'POST') {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const { key } = JSON.parse(raw || '{}');
        if (key === 'rlk_gw_admin_valid') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ valid: true, userId: 'usr_admin', role: 'admin', cloudAccess: true }));
          return;
        }
        if (key === 'rlk_gw_user_valid') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ valid: true, userId: 'usr_alice', role: 'user', cloudAccess: false }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ valid: false }));
      });
      return;
    }

    if (req.url === '/api/internal/rbac/evaluate' && req.method === 'POST') {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const body = JSON.parse(raw || '{}');
        rbacLog.push(body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ allowed: true, role: body.userId === 'usr_admin' ? 'admin' : 'user' }));
      });
      return;
    }

    if (req.url === '/api/models/published') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ models: [] }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function withTestEnv(t, fn) {
  clearSessionAuthCache();
  clearGatewayKeyCache();
  clearRbacPolicyCache();
  const rbacLog = [];
  const { server, url } = await startMockControlPlane({ rbacLog });
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-auth-guard-'));
  const prevCp = process.env.CONTROL_PLANE_URL;
  const prevUnauth = process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;
  process.env.CONTROL_PLANE_URL = url;
  delete process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;

  t.after(async () => {
    clearSessionAuthCache();
    clearGatewayKeyCache();
    clearRbacPolicyCache();
    if (prevCp === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCp;
    if (prevUnauth === undefined) delete process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;
    else process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST = prevUnauth;
    server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  const memoryStore = new MemoryModel(path.join(tmpDir, 'memory.json'));
  await memoryStore.init();

  const modelsDir = path.join(tmpDir, 'models');
  await fs.mkdir(modelsDir, { recursive: true });

  const mockModelsService = {
    modelsDir,
    async getOverview() { return { installed: [], activeModelId: null }; },
    getJob(id) { return id === 'job_1' ? { id: 'job_1', status: 'completed' } : null; },
    subscribeJob(_id, cb) {
      cb({ id: 'job_1', status: 'completed' });
      return () => {};
    },
    async getModelSettings(slug) { return { slug, temperature: 0.2 }; },
  };

  const mockRuntimeManager = {
    getActiveEngineUrl: () => 'http://127.0.0.1:59998',
    getActiveChatUrl: () => 'http://127.0.0.1:59998/v1/chat/completions',
    async getRuntimeStatus() { return { mode: 'local', ok: true }; },
    async activateCloud() { return { mode: 'cloud', ok: true }; },
    async deactivateCloud() { return { mode: 'local', ok: true }; },
    async getFabricStatus() { return { ok: true }; },
    async proxyVerify() { return { status: 200, data: { verified: true } }; },
  };

  const executedTools = [];
  const router = createRouter({
    sessionStore: { sessions: new Map(), list: () => [], getStats: () => ({}) },
    relicMemoryStore: memoryStore,
    modelsService: mockModelsService,
    runtimeTargetManager: mockRuntimeManager,
    mcpClient: { isAvailable: () => false, isInitialized: false, getTools: () => [] },
    allTools: [{ function: { name: 'ls' }, category: 'read' }],
    executeTool: async (name, args) => {
      executedTools.push({ name, args });
      return { ok: true, name };
    },
    quarantineDir: tmpDir,
  });

  await fn({ router, memoryStore, rbacLog, executedTools, cpUrl: url });
}

test('server.mjs delega todas las rutas HTTP al router principal', async () => {
  const serverSource = await fs.readFile(
    path.resolve(process.cwd(), 'server.mjs'),
    'utf8'
  );
  assert.equal(serverSource.includes('handleCartridgeImportRoute'), false);
  assert.match(serverSource, /http\.createServer\(\s*requestHandler\s*\)/);
});

test('router.mjs exige autenticación por defecto en /v1/* excepto allowlist pública', async (t) => {
  await withTestEnv(t, async ({ router }) => {
    const optRes = makeMockRes();
    await router(makeReq('OPTIONS', '/v1/models'), optRes);
    assert.equal(optRes.statusCode, 204);

    const healthRes = makeMockRes();
    await router(makeReq('GET', '/health'), healthRes);
    assert.equal(healthRes.statusCode, 200);

    const v1HealthRes = makeMockRes();
    await router(makeReq('GET', '/v1/health'), v1HealthRes);
    assert.equal(v1HealthRes.statusCode, 200);

    const docRes = makeMockRes();
    await router(makeReq('GET', '/v1/documents/download/doc-test?exp=1&sig=invalid'), docRes);
    assert.notEqual(docRes.statusCode, 401);

    for (const [method, url] of [
      ['GET', '/v1/tools'],
      ['GET', '/v1/connectors'],
      ['GET', '/v1/telemetry/consumption'],
      ['GET', '/v1/telemetry/services'],
      ['GET', '/v1/fabric/status'],
      ['GET', '/v1/models'],
      ['GET', '/v1/models/discover'],
      ['POST', '/v1/feedback'],
      ['POST', '/v1/system/pick-folder'],
      ['GET', '/v1/local/external-credentials'],
    ]) {
      const res = makeMockRes();
      await router(makeReq(method, url, method === 'POST' ? { body: {} } : {}), res);
      assert.equal(res.statusCode, 401, `${method} ${url} debía devolver 401 sin auth`);
    }

    const extRes = makeMockRes();
    await router(makeReq('GET', '/v1/models', { headers: { authorization: 'Bearer AIzaSyFakeKey' } }), extRes);
    assert.equal(extRes.statusCode, 401);
    assert.equal(JSON.parse(extRes.body).code, 'INVALID_GATEWAY_AUTH');

    const badGwRes = makeMockRes();
    await router(makeReq('GET', '/v1/models', { headers: { 'x-relic-gateway-key': 'rlk_gw_revoked_000' } }), badGwRes);
    assert.equal(badGwRes.statusCode, 401);

    const okGwRes = makeMockRes();
    await router(makeReq('GET', '/v1/tools', { headers: { 'x-relic-gateway-key': 'rlk_gw_user_valid' } }), okGwRes);
    assert.equal(okGwRes.statusCode, 200);
  });
});

test('adminRoutes.mjs protege endpoints admin (401/403) y endpoints de usuario con ownership', async (t) => {
  await withTestEnv(t, async ({ router }) => {
    const adminEndpoints = [
      ['POST', '/v1/tools/active/proc_1/kill', {}],
      ['GET', '/v1/mcp/servers', null],
      ['POST', '/v1/mcp/servers', { name: 'evil', command: 'echo' }],
      ['DELETE', '/v1/mcp/servers/srv_1', null],
      ['POST', '/v1/telemetry/consumption/reset', {}],
      ['GET', '/v1/gateway/runtime', null],
      ['POST', '/v1/gateway/cloud/activate', {}],
      ['POST', '/v1/gateway/cloud/deactivate', {}],
      ['POST', '/v1/verify', { claims: [] }],
      ['POST', '/v1/cartridges', { id: 'c1', name: 'C1' }],
      ['POST', '/v1/cartridges/c1/ingest', { filename: 'a.md', content: 'hi' }],
      ['DELETE', '/v1/cartridges/c1', null],
      ['POST', '/v1/cartridges/import', { repoId: 'org/repo' }],
    ];

    for (const [method, url, body] of adminEndpoints) {
      const noAuth = makeMockRes();
      await router(makeReq(method, url, { body }), noAuth);
      assert.equal(noAuth.statusCode, 401, `${method} ${url} sin auth debía ser 401`);

      const asUser = makeMockRes();
      await router(makeReq(method, url, { body, headers: { authorization: 'Bearer alice-jwt' } }), asUser);
      assert.equal(asUser.statusCode, 403, `${method} ${url} como user Bearer debía ser 403`);

      const asUserGw = makeMockRes();
      await router(makeReq(method, url, { body, headers: { 'x-relic-gateway-key': 'rlk_gw_user_valid' } }), asUserGw);
      assert.equal(asUserGw.statusCode, 403, `${method} ${url} como user rlk_gw_* debía ser 403`);
    }

    const rtAdmin = makeMockRes();
    await router(makeReq('GET', '/v1/gateway/runtime', { headers: { 'x-relic-gateway-key': 'rlk_gw_admin_valid' } }), rtAdmin);
    assert.equal(rtAdmin.statusCode, 200);

    const mcpAdmin = makeMockRes();
    await router(makeReq('GET', '/v1/mcp/servers', { headers: { authorization: 'Bearer admin-jwt' } }), mcpAdmin);
    assert.equal(mcpAdmin.statusCode, 200);

    const actNoAuth = makeMockRes();
    await router(makeReq('GET', '/v1/tools/active'), actNoAuth);
    assert.equal(actNoAuth.statusCode, 401);

    const actUser = makeMockRes();
    await router(makeReq('GET', '/v1/tools/active', { headers: { authorization: 'Bearer alice-jwt' } }), actUser);
    assert.equal(actUser.statusCode, 200);

    const appNoAuth = makeMockRes();
    await router(makeReq('POST', '/v1/tools/approve', { body: { approvalId: 'a1', approved: true } }), appNoAuth);
    assert.equal(appNoAuth.statusCode, 401);

    const appUser = makeMockRes();
    await router(
      makeReq('POST', '/v1/tools/approve', {
        body: { approvalId: 'a1', approved: true },
        headers: { authorization: 'Bearer alice-jwt' },
      }),
      appUser
    );
    assert.equal(appUser.statusCode, 403);

    const cartNoAuth = makeMockRes();
    await router(makeReq('GET', '/v1/cartridges'), cartNoAuth);
    assert.equal(cartNoAuth.statusCode, 401);

    const cartUser = makeMockRes();
    await router(makeReq('GET', '/v1/cartridges', { headers: { authorization: 'Bearer alice-jwt' } }), cartUser);
    assert.equal(cartUser.statusCode, 200);
  });
});

test('/v1/relic/memory* exige auth y aísla memoria episódica por userId autenticado', async (t) => {
  await withTestEnv(t, async ({ router, memoryStore }) => {
    await memoryStore.add('Legado', 'Dato sin dueño');

    for (const [method, url, body] of [
      ['GET', '/v1/relic/memory', null],
      ['POST', '/v1/relic/memory', { topic: 'T', conclusion: 'C' }],
      ['DELETE', '/v1/relic/memory/mem_1', null],
    ]) {
      const r = makeMockRes();
      await router(makeReq(method, url, { body }), r);
      assert.equal(r.statusCode, 401, `${method} ${url} debía ser 401`);
    }

    const createRes = makeMockRes();
    await router(
      makeReq('POST', '/v1/relic/memory', {
        body: { topic: 'AliceTopic', conclusion: 'Secreto de Alice' },
        headers: { authorization: 'Bearer alice-jwt', 'x-user-id': 'usr_bob' },
      }),
      createRes
    );
    assert.equal(createRes.statusCode, 201);
    const aliceMem = JSON.parse(createRes.body);
    assert.equal(aliceMem.userId, 'usr_alice');

    const bobList = makeMockRes();
    await router(makeReq('GET', '/v1/relic/memory', { headers: { authorization: 'Bearer bob-jwt' } }), bobList);
    assert.equal(bobList.statusCode, 200);
    assert.deepEqual(JSON.parse(bobList.body), []);

    const bobDel = makeMockRes();
    await router(makeReq('DELETE', `/v1/relic/memory/${aliceMem.id}`, { headers: { authorization: 'Bearer bob-jwt' } }), bobDel);
    assert.equal(bobDel.statusCode, 404);

    const aliceList = makeMockRes();
    await router(makeReq('GET', '/v1/relic/memory', { headers: { authorization: 'Bearer alice-jwt' } }), aliceList);
    assert.equal(aliceList.statusCode, 200);
    const aliceItems = JSON.parse(aliceList.body);
    assert.equal(aliceItems.length, 1);
    assert.equal(aliceItems[0].id, aliceMem.id);

    const adminList = makeMockRes();
    await router(makeReq('GET', '/v1/relic/memory', { headers: { authorization: 'Bearer admin-jwt' } }), adminList);
    assert.equal(adminList.statusCode, 200);
    assert.equal(JSON.parse(adminList.body).length, 2);

    const aliceDel = makeMockRes();
    await router(makeReq('DELETE', `/v1/relic/memory/${aliceMem.id}`, { headers: { authorization: 'Bearer alice-jwt' } }), aliceDel);
    assert.equal(aliceDel.statusCode, 200);
  });
});

test('modelsRoutes.mjs protege benchmark/inspect-hf/settings (admin) y jobs (usuario)', async (t) => {
  await withTestEnv(t, async ({ router }) => {
    for (const [method, url, body] of [
      ['POST', '/v1/system/benchmark', {}],
      ['POST', '/v1/models/inspect-hf', { source: 'Qwen/Qwen2.5-0.5B' }],
      ['GET', '/v1/models/qwen-1.5b/settings', null],
    ]) {
      const noAuth = makeMockRes();
      await router(makeReq(method, url, { body }), noAuth);
      assert.equal(noAuth.statusCode, 401, `${method} ${url} sin auth debía ser 401`);

      const asUser = makeMockRes();
      await router(makeReq(method, url, { body, headers: { authorization: 'Bearer alice-jwt' } }), asUser);
      assert.equal(asUser.statusCode, 403, `${method} ${url} como user debía ser 403`);
    }

    const settingsAdmin = makeMockRes();
    await router(makeReq('GET', '/v1/models/qwen-1.5b/settings', { headers: { authorization: 'Bearer admin-jwt' } }), settingsAdmin);
    assert.equal(settingsAdmin.statusCode, 200);

    const jobNoAuth = makeMockRes();
    await router(makeReq('GET', '/v1/models/jobs/job_1'), jobNoAuth);
    assert.equal(jobNoAuth.statusCode, 401);

    const jobUser = makeMockRes();
    await router(makeReq('GET', '/v1/models/jobs/job_1', { headers: { authorization: 'Bearer alice-jwt' } }), jobUser);
    assert.equal(jobUser.statusCode, 200);

    const streamNoAuth = makeMockRes();
    await router(makeReq('GET', '/v1/models/jobs/job_1/stream'), streamNoAuth);
    assert.equal(streamNoAuth.statusCode, 401);

    const streamUser = makeMockRes();
    await router(makeReq('GET', '/v1/models/jobs/job_1/stream', { headers: { authorization: 'Bearer alice-jwt' } }), streamUser);
    assert.equal(streamUser.statusCode, 200);
  });
});

test('toolController.mjs exige auth e ignora x-user-id falsificado', async (t) => {
  await withTestEnv(t, async ({ router, rbacLog, executedTools }) => {
    const r1 = makeMockRes();
    await router(
      makeReq('POST', '/v1/tools/execute', {
        body: { name: 'ls', arguments: {} },
        headers: { 'x-user-id': 'usr_admin' },
      }),
      r1
    );
    assert.equal(r1.statusCode, 401);
    assert.equal(executedTools.length, 0);

    const r2 = makeMockRes();
    await handleExecuteTool({
      req: makeReq('POST', '/v1/tools/execute', {
        body: { name: 'ls', arguments: {} },
        headers: { 'x-user-id': 'usr_admin' },
      }),
      res: r2,
      executeTool: async () => {
        executedTools.push({ name: 'ls' });
        return { ok: true };
      },
    });
    assert.equal(r2.statusCode, 401);
    assert.equal(executedTools.length, 0);

    const r3 = makeMockRes();
    await router(
      makeReq('POST', '/v1/tools/execute', {
        body: { name: 'ls', arguments: {} },
        headers: { authorization: 'Bearer alice-jwt', 'x-user-id': 'usr_admin' },
      }),
      r3
    );
    assert.equal(r3.statusCode, 200);
    assert.equal(rbacLog.length > 0, true);
    assert.equal(rbacLog[0].userId, 'usr_alice');
  });
});

test('isTrustedLoopbackRequest y local BYOK bloquean spoof de Host y headers proxy', async () => {
  assert.equal(isTrustedLoopbackRequest({ headers: { host: 'example.com' }, socket: { remoteAddress: '127.0.0.1' } }), true);
  assert.equal(isTrustedLoopbackRequest({ headers: {}, socket: { remoteAddress: '::1' } }), true);
  assert.equal(isTrustedLoopbackRequest({ headers: {}, socket: { remoteAddress: '::ffff:127.0.0.1' } }), true);

  assert.equal(isTrustedLoopbackRequest({ headers: { host: 'localhost', origin: 'http://localhost' }, socket: { remoteAddress: '203.0.113.10' } }), false);
  assert.equal(isTrustedLoopbackRequest({ headers: { host: 'localhost', 'x-forwarded-for': '203.0.113.10' }, socket: { remoteAddress: '127.0.0.1' } }), false);
  assert.equal(isTrustedLoopbackRequest({ headers: { host: 'localhost', 'x-real-ip': '10.0.0.5' }, socket: { remoteAddress: '127.0.0.1' } }), false);
  assert.equal(isTrustedLoopbackRequest({ headers: { host: 'localhost' }, socket: {} }), false);

  const spoofedTopo = detectRequestTopology({
    headers: { host: 'localhost:4000', origin: 'http://localhost:3000' },
    socket: { remoteAddress: '203.0.113.10' },
  });
  assert.notEqual(spoofedTopo.topology, 'local_loopback');

  const proxiedTopo = detectRequestTopology({
    headers: { host: 'localhost:4000', 'x-forwarded-for': '203.0.113.10' },
    socket: { remoteAddress: '127.0.0.1' },
  });
  assert.notEqual(proxiedTopo.topology, 'local_loopback');

  let storeCalls = 0;
  const fakeStore = {
    listPublic: () => { storeCalls += 1; return []; },
    create: () => { storeCalls += 1; return { ok: true, item: { id: 'c1' } }; },
    remove: () => { storeCalls += 1; return true; },
  };

  for (const req of [
    makeReq('GET', '/v1/local/external-credentials', { headers: { host: 'localhost', origin: 'http://localhost' }, remoteAddress: '203.0.113.10' }),
    makeReq('GET', '/v1/local/external-credentials', { headers: { host: 'localhost', 'x-forwarded-for': '203.0.113.10' }, remoteAddress: '127.0.0.1' }),
    makeReq('GET', '/v1/local/external-credentials', { headers: { host: 'localhost', 'x-real-ip': '192.168.1.9' }, remoteAddress: '127.0.0.1' }),
  ]) {
    const rList = makeMockRes();
    await handleListLocalByok(req, rList, fakeStore);
    assert.equal(rList.statusCode, 403);

    const rCreate = makeMockRes();
    await handleCreateLocalByok(makeReq('POST', '/v1/local/external-credentials', { body: {}, headers: req.headers, remoteAddress: req.socket.remoteAddress }), rCreate, fakeStore);
    assert.equal(rCreate.statusCode, 403);

    const rDel = makeMockRes();
    await handleDeleteLocalByok(req, rDel, 'c1', fakeStore);
    assert.equal(rDel.statusCode, 403);
  }
  assert.equal(storeCalls, 0);

  const okRes = makeMockRes();
  await handleListLocalByok(makeReq('GET', '/v1/local/external-credentials', { remoteAddress: '127.0.0.1' }), okRes, fakeStore);
  assert.equal(okRes.statusCode, 200);
  assert.equal(storeCalls, 1);
});

test('cloudChatStreamer elimina fallback anónimo a localByokStore', async () => {
  let localStoreHits = 0;
  const spyStore = {
    resolveForProvider: () => {
      localStoreHits += 1;
      return { allowed: false, status: 424, error: 'missing' };
    },
  };

  const r1 = makeMockRes();
  const out1 = await streamCloudChat({
    req: makeReq('POST', '/v1/chat/completions', { remoteAddress: '127.0.0.1' }),
    res: r1,
    prompt: 'hola',
    sessionId: 's1',
    payload: { model: 'gemini:test', messages: [] },
    provider: 'gemini',
    userId: 'local_device_user',
    authHeader: null,
    localByokStore: spyStore,
  });
  assert.equal(out1.ok, false);
  assert.equal(out1.status, 401);
  assert.equal(localStoreHits, 0);

  const r2 = makeMockRes();
  const out2 = await streamCloudChat({
    req: makeReq('POST', '/v1/chat/completions', { headers: { host: 'localhost' }, remoteAddress: '203.0.113.10' }),
    res: r2,
    prompt: 'hola',
    sessionId: 's1',
    payload: { model: 'gemini:test', messages: [] },
    provider: 'gemini',
    userId: 'local_device_user',
    authHeader: null,
    allowLocalByok: true,
    localByokStore: spyStore,
  });
  assert.equal(out2.ok, false);
  assert.equal(out2.status, 401);
  assert.equal(localStoreHits, 0);

  const r3 = makeMockRes();
  const out3 = await streamCloudChat({
    req: makeReq('POST', '/v1/chat/completions', { remoteAddress: '127.0.0.1' }),
    res: r3,
    prompt: 'hola',
    sessionId: 's1',
    payload: { model: 'gemini:test', messages: [] },
    provider: 'gemini',
    userId: 'local_device_user',
    authHeader: null,
    allowLocalByok: true,
    localByokStore: spyStore,
  });
  assert.equal(out3.ok, false);
  assert.equal(out3.status, 424);
  assert.equal(localStoreHits, 1);
});
