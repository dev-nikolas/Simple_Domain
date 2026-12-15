import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { detectRequestTopology } from '../services/connection/requestTopologyDetector.mjs';
import { ConnectionProfileService } from '../services/connection/connectionProfileService.mjs';
import { handlePutConnectionProfile, handleGetConnectionProfile } from '../controllers/connectionController.mjs';
import { enrichModelsOverviewWithTopology } from '../services/models/modelsOverviewEnricher.mjs';
import { LocalByokStore } from '../services/providers/localByokStore.mjs';
import { ChatOrchestratorService } from '../services/ChatOrchestratorService.mjs';

function makeMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    chunks: [],
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    writeHead(c, h) {
      this.statusCode = c;
      if (h) Object.entries(h).forEach(([k, v]) => { this.headers[k.toLowerCase()] = v; });
    },
    write(chunk) { this.chunks.push(String(chunk)); },
    end(chunk) {
      if (chunk) {
        this.body = String(chunk);
        this.chunks.push(this.body);
      }
    },
  };
}

test('detectRequestTopology clasifica Tailscale VPS, LAN y Loopback correctamente', () => {
  const ts = detectRequestTopology({ headers: { origin: 'https://user.tailad6e80.ts.net', host: 'agentic_gateway:3000' } });
  assert.equal(ts.topology, 'vps_remote');
  assert.equal(ts.isTailscale, true);
  assert.equal(ts.hostModelOrigin, 'vps');
  assert.equal(ts.isRemoteWebClient, true);

  const lan = detectRequestTopology({ headers: { host: '192.168.1.50:3001' } });
  assert.equal(lan.topology, 'lan_network');
  assert.equal(lan.hostModelOrigin, 'vps');

  const local = detectRequestTopology({ headers: { host: '127.0.0.1:3001' } });
  assert.equal(local.topology, 'local_loopback');
  assert.equal(local.hostModelOrigin, 'local');
  assert.equal(local.isRemoteWebClient, false);
});

test('enrichModelsOverviewWithTopology etiqueta modelos del servidor como vps en acceso remoto y local en loopback', () => {
  const raw = {
    installed: [{ id: 'models/qwen/qwen.relic', slug: 'qwen', installed: true }],
    recommended: [{ id: 'qwen-1.5b', repoId: 'Qwen/Qwen2.5-1.5B' }],
  };

  const vpsView = enrichModelsOverviewWithTopology(raw, { headers: { origin: 'https://user.tailad6e80.ts.net' } });
  assert.equal(vpsView.connection.topology, 'vps_remote');
  assert.equal(vpsView.installed[0].origin, 'vps');
  assert.equal(vpsView.installed[0].provider, 'relic_vps');
  assert.equal(vpsView.installed[0].hosting.downloadedOnClient, false);

  const localView = enrichModelsOverviewWithTopology(raw, { headers: { host: 'localhost:3001' } });
  assert.equal(localView.connection.topology, 'local_loopback');
  assert.equal(localView.installed[0].origin, 'local');
  assert.equal(localView.installed[0].hosting.downloadedOnClient, true);
});

test('ConnectionProfileService auto-detecta VPS en getEffectiveProfile y PUT exige rol admin', async (t) => {
  const cpServer = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    const role = auth.includes('admin-tok') ? 'admin' : 'user';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ user: { id: 'u1', role } }));
  });
  await new Promise((r) => cpServer.listen(0, '127.0.0.1', r));
  const cpPort = cpServer.address().port;
  const prevCp = process.env.CONTROL_PLANE_URL;
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${cpPort}`;
  t.after(() => {
    cpServer.close();
    if (prevCp === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCp;
  });

  const svc = new ConnectionProfileService();
  const getRes = makeMockRes();
  await handleGetConnectionProfile({
    headers: { authorization: 'Bearer user-tok', origin: 'https://user.tailad6e80.ts.net' },
  }, getRes, svc);
  const bodyGet = JSON.parse(getRes.body);
  assert.equal(bodyGet.mode, 'vps_ssh');
  assert.equal(bodyGet.status, 'connected');
  assert.equal(bodyGet.canManageHost, false);

  const putUserRes = makeMockRes();
  await handlePutConnectionProfile({
    headers: { authorization: 'Bearer user-tok', 'content-type': 'application/json' },
    on(e, cb) { if (e === 'data') cb(JSON.stringify({ mode: 'vps_ssh', vpsHost: 'x.ts.net' })); if (e === 'end') cb(); },
  }, putUserRes, svc);
  assert.equal(putUserRes.statusCode, 403);

  const putAdminRes = makeMockRes();
  await handlePutConnectionProfile({
    headers: { authorization: 'Bearer admin-tok', 'content-type': 'application/json' },
    on(e, cb) { if (e === 'data') cb(JSON.stringify({ mode: 'vps_ssh', vpsHost: 'x.ts.net' })); if (e === 'end') cb(); },
  }, putAdminRes, svc);
  assert.equal(putAdminRes.statusCode, 200);
});

test('LocalByokStore cifra secretos con AES-256-GCM y ChatOrchestratorService enruta Cloud BYOK sin motor local', async (t) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-local-byok-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));

  const store = new LocalByokStore(path.join(tmpDir, 'creds.json'));
  const created = store.create({ provider: 'gemini', label: 'Mi Gemini', secret: 'AIzaSyTestSecretKey1234', deployment: 'gemini-2.5-flash' });
  assert.equal(created.ok, true);
  assert.equal(created.item.maskedHint.includes('••••'), true);

  const cpServer = http.createServer((req, res) => {
    if (req.url.startsWith('/api/internal/chat-preflight')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        user: { id: 'usr_1', role: 'user', cloudAccess: true, activeAccount: true },
        config: { enableRelicAgent: false, maxTokens: 512 },
        models: { enabledModels: [], recommended: [] },
        quota: { allowed: true },
        quotaStatusCode: 200,
      }));
      return;
    }
    if (req.url === '/api/internal/external-credentials/resolve') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        allowed: true,
        source: 'user_byok',
        provider: 'gemini',
        secret: 'AIzaSyUserPersonalKey',
        endpoint: 'https://mock-cloud.local/v1/chat/completions',
        timeoutMs: 5000,
      }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((r) => cpServer.listen(0, '127.0.0.1', r));
  const cpPort = cpServer.address().port;
  const prevCp = process.env.CONTROL_PLANE_URL;
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${cpPort}`;
  t.after(() => {
    cpServer.close();
    if (prevCp === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCp;
  });

  const orchestrator = new ChatOrchestratorService({
    sessionStore: { get: () => null, appendMessage: () => {} },
    memoryStore: { list: () => [] },
    modelsService: { getOverview: async () => ({ installed: [], activeModelId: null, engine: { online: false } }) },
    fetchClient: async (url, opts) => {
      if (String(url).includes('mock-cloud.local')) {
        return new Response(JSON.stringify({ choices: [{ message: { content: 'Respuesta desde Gemini BYOK' } }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return fetch(url, opts);
    },
  });

  const res = makeMockRes();
  await orchestrator.dispatch({
    req: { headers: { authorization: 'Bearer user-jwt' } },
    res,
    payload: {
      model: 'gemini:gemini-2.5-flash',
      messages: [{ role: 'user', content: 'Hola cloud' }],
    },
  });

  const output = res.chunks.join('');
  assert.equal(res.statusCode, 200);
  assert.ok(output.includes('Respuesta desde Gemini BYOK'));
  assert.ok(output.includes('[DONE]'));
});
