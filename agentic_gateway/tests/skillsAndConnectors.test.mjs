import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Readable } from 'node:stream';
import {
  seedDefaultSkillsToControlPlane,
  fetchActiveSkillsForChat,
} from '../services/skills/SkillSeederAndLoader.mjs';
import { ModelPolicyGuard } from '../services/chat/ModelPolicyGuard.mjs';
import { buildRequestContext } from '../services/chat/toolCallHelpers.mjs';
import { createRouter } from '../routes/router.mjs';
import { SessionModel } from '../models/SessionModel.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';
import { LOCAL_TOOLS } from '../tools/index.mjs';
import os from 'node:os';
import path from 'node:path';

function createMockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    writableEnded: false,
    setHeader(key, val) {
      this.headers[key.toLowerCase()] = val;
    },
    writeHead(code, hdrs) {
      this.statusCode = code;
      if (hdrs) Object.entries(hdrs).forEach(([k, v]) => { this.headers[k.toLowerCase()] = v; });
    },
    write(chunk) {
      this.body += String(chunk);
    },
    end(chunk) {
      if (chunk) this.body += String(chunk);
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

test('SkillSeederAndLoader - seedDefaultSkillsToControlPlane escanea skills/**/*.md y reintenta 1 vez', async () => {
  let attempts = 0;
  let capturedBody = null;
  let capturedHeaders = null;

  const mockFetch = async (url, opts) => {
    attempts++;
    assert.ok(url.endsWith('/api/internal/skills/seed'));
    if (attempts === 1) {
      throw new Error('ECONNREFUSED');
    }
    capturedHeaders = opts.headers;
    capturedBody = JSON.parse(opts.body);
    return { ok: true, status: 200, json: async () => ({ seeded: capturedBody.skills.length }) };
  };

  const result = await seedDefaultSkillsToControlPlane({
    controlPlaneUrl: 'http://127.0.0.1:4100',
    serviceSecret: 'sec-test-123',
    fetchClient: mockFetch,
    retryDelayMs: 10,
  });

  assert.equal(result.ok, true);
  assert.equal(attempts, 2);
  assert.equal(capturedHeaders['x-service-token'], 'sec-test-123');
  const slugs = capturedBody.skills.map((s) => s.slug).sort();
  assert.deepEqual(slugs, ['documents/excel', 'documents/pdf', 'documents/word']);
  for (const skill of capturedBody.skills) {
    assert.deepEqual(skill.allowedModels, ['*']);
    assert.ok(skill.instructionsMd.length > 20);
  }
});

test('SkillSeederAndLoader - fetchActiveSkillsForChat filtra por enabled/modelId, ordena isDefault DESC, slug ASC y limita a <= 4000 chars', async () => {
  const skillsPayload = [
    {
      slug: 'z-custom',
      name: 'Z Custom',
      enabled: true,
      isDefault: false,
      allowedModels: ['qwen-7b'],
      instructionsMd: 'Instrucciones Z Custom',
    },
    {
      slug: 'a-disabled',
      name: 'Disabled Skill',
      enabled: false,
      isDefault: true,
      allowedModels: ['*'],
      instructionsMd: 'No debe aparecer',
    },
    {
      slug: 'other-model-only',
      name: 'Other Model',
      enabled: true,
      isDefault: true,
      allowedModels: ['llama-3'],
      instructionsMd: 'No aplica a qwen-7b',
    },
    {
      slug: 'b-default',
      name: 'B Default',
      enabled: true,
      isDefault: true,
      allowedModels: ['*'],
      instructionsMd: 'Default B',
    },
    {
      slug: 'a-default',
      name: 'A Default',
      enabled: true,
      isDefault: true,
      allowedModels: ['*'],
      instructionsMd: 'Default A',
    },
    {
      slug: 'zz-huge',
      name: 'Huge Skill',
      enabled: true,
      isDefault: false,
      allowedModels: ['*'],
      instructionsMd: 'X'.repeat(5000),
    },
  ];

  const mockFetch = async (url, opts) => {
    assert.ok(url.endsWith('/api/skills'));
    assert.equal(opts.headers.Authorization, 'Bearer user-jwt');
    return {
      ok: true,
      status: 200,
      json: async () => ({ skills: skillsPayload }),
    };
  };

  const block = await fetchActiveSkillsForChat({
    authHeader: 'Bearer user-jwt',
    modelId: 'qwen-7b',
    controlPlaneUrl: 'http://127.0.0.1:4100',
    fetchClient: mockFetch,
  });

  assert.ok(block.startsWith('<relic_skills>\n'));
  assert.ok(block.endsWith('\n</relic_skills>'));
  assert.ok(block.length <= 4000, `Expected <= 4000 chars, got ${block.length}`);
  assert.ok(!block.includes('Disabled Skill'));
  assert.ok(!block.includes('Other Model'));
  assert.ok(!block.includes('Huge Skill'));

  const idxA = block.indexOf('### A Default');
  const idxB = block.indexOf('### B Default');
  const idxZ = block.indexOf('### Z Custom');
  assert.ok(idxA !== -1 && idxB !== -1 && idxZ !== -1);
  assert.ok(idxA < idxB, 'isDefault DESC, slug ASC: a-default antes de b-default');
  assert.ok(idxB < idxZ, 'isDefault DESC: defaults antes de custom');
});

test('ModelPolicyGuard + buildRequestContext - inyecta <relic_skills> después del systemPrompt base manteniendo prefijo estable', async () => {
  const mockFetch = async (url) => {
    if (url.endsWith('/api/user/config')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ role: 'user', systemPrompt: 'BASE_PREFIX_PROMPT' }),
      };
    }
    if (url.endsWith('/api/models/published')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ enabledModels: ['qwen-7b'] }),
      };
    }
    if (url.endsWith('/api/skills')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          skills: [
            {
              slug: 'documents/word',
              name: 'Word Skill',
              enabled: true,
              isDefault: true,
              allowedModels: ['*'],
              instructionsMd: 'Usa JSON estructurado para docx.',
            },
          ],
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const guard = new ModelPolicyGuard({
    modelsService: {
      async getOverview() {
        return { activeModelId: 'qwen-7b', installed: [{ id: 'qwen-7b' }], engine: { online: true } };
      },
    },
    fetchClient: mockFetch,
  });

  const auth = await guard.authorizeAndResolveSettings({
    req: { headers: { authorization: 'Bearer user-jwt' } },
    payload: { model: 'qwen-7b' },
  });

  assert.equal(auth.allowed, true);
  assert.ok(auth.skillsBlock.includes('<relic_skills>'));

  const ctx = await buildRequestContext({
    prompt: 'Crea un word',
    payload: { model: 'qwen-7b' },
    activeModelId: auth.activeModelId,
    modelSettings: auth.effectiveSettings,
    allTools: [],
    userRole: auth.userRole,
  });

  const sysMsg = String(ctx.finalMessages[0].content || '');
  // Prefijo estable (no depende de skills/override por turno).
  assert.ok(sysMsg.length > 0);
  assert.ok(sysMsg.includes('technical assistant'), 'base estable por defecto');
  // Skills y override de usuario van en contexto dinámico separado (no contaminan prefijo).
  const dynMsg = ctx.finalMessages.find((m, i) => i > 0 && String(m.content || '').includes('[Contexto dinámico de sesión]'));
  assert.ok(dynMsg, 'debe existir mensaje dinámico');
  const dyn = String(dynMsg.content || '');
  assert.ok(dyn.includes('<relic_skills>'));
  assert.ok(dyn.includes('BASE_PREFIX_PROMPT'));
  assert.ok(dyn.indexOf('BASE_PREFIX_PROMPT') < dyn.indexOf('<relic_skills>'));
});

test('Router - /v1/connectors* con requireAdminRole (403 non-admin, 200 admin + sync CP) y alias /v1/tools*', async (t) => {
  const syncedStates = [];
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
    if (req.url.startsWith('/api/connectors/state/') && req.method === 'PUT') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        syncedStates.push({ url: req.url, auth, body: JSON.parse(body || '{}') });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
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
    sessionStore: new SessionModel(path.join(os.tmpdir(), `sess-${Date.now()}.json`), ''),
    relicMemoryStore: new MemoryModel(path.join(os.tmpdir(), `mem-${Date.now()}.json`)),
    allTools: LOCAL_TOOLS,
    executeTool: async () => ({ ok: true }),
    quarantineDir: os.tmpdir(),
  });

  // 1. GET /v1/connectors (autenticado)
  const getRes = createMockResponse();
  await router(createJsonRequest('GET', '/v1/connectors', null, { authorization: 'Bearer user-token' }), getRes);
  assert.equal(getRes.statusCode, 200);
  const getBody = JSON.parse(getRes.body);
  assert.ok(Array.isArray(getBody.connectors));
  assert.ok(Array.isArray(getBody.tools));

  // 2. PATCH /v1/connectors/:name con usuario non-admin -> 403
  const patchUserRes = createMockResponse();
  await router(
    createJsonRequest('PATCH', '/v1/connectors/web_search', { enabled: false }, { authorization: 'Bearer user-token' }),
    patchUserRes
  );
  assert.equal(patchUserRes.statusCode, 403);

  // 3. PATCH /v1/tools/:name (alias) con usuario non-admin -> 403
  const patchToolUserRes = createMockResponse();
  await router(
    createJsonRequest('PATCH', '/v1/tools/web_search', { enabled: false }, { authorization: 'Bearer user-token' }),
    patchToolUserRes
  );
  assert.equal(patchToolUserRes.statusCode, 403);

  // 4. PATCH /v1/connectors/:name con admin -> 200 y sync a Control Plane
  const patchAdminRes = createMockResponse();
  await router(
    createJsonRequest('PATCH', '/v1/connectors/web_search', { enabled: false }, { authorization: 'Bearer admin-token' }),
    patchAdminRes
  );
  assert.equal(patchAdminRes.statusCode, 200);
  assert.deepEqual(JSON.parse(patchAdminRes.body), { name: 'web_search', enabled: false });
  assert.equal(syncedStates.length, 1);
  assert.equal(syncedStates[0].url, '/api/connectors/state/web_search');
  assert.deepEqual(syncedStates[0].body, { enabled: false });

  // Restaurar estado original del catálogo
  const restoreRes = createMockResponse();
  await router(
    createJsonRequest('PATCH', '/v1/connectors/web_search', { enabled: true }, { authorization: 'Bearer admin-token' }),
    restoreRes
  );
  assert.equal(restoreRes.statusCode, 200);

  // 5. GET /v1/connectors/active (autenticado)
  const activeRes = createMockResponse();
  await router(createJsonRequest('GET', '/v1/connectors/active', null, { authorization: 'Bearer user-token' }), activeRes);
  assert.equal(activeRes.statusCode, 200);
  assert.ok(Array.isArray(JSON.parse(activeRes.body).processes));
});
