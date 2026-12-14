import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import {
  SequentialCoordinator,
  MAX_ROLES_PER_RUN,
  DEFAULT_STEP_TIMEOUT_MS,
  DEFAULT_MAX_TOKENS,
} from '../services/agents/SequentialCoordinator.mjs';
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
      if (hdrs) Object.entries(hdrs).forEach(([k, v]) => { this.headers[k.toLowerCase()] = v; });
    },
    end(chunk) { this.body = chunk ? String(chunk) : ''; },
  };
}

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

async function readHttpBody(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

test('SequentialCoordinator - constantes de límites Fase 6', () => {
  assert.equal(MAX_ROLES_PER_RUN, 4);
  assert.equal(DEFAULT_STEP_TIMEOUT_MS, 30000);
  assert.equal(DEFAULT_MAX_TOKENS, 512);
});

test('SequentialCoordinator - ejecución estrictamente secuencial (activeCount <= 1), aislamiento de contexto y handoff compacto', async (t) => {
  let activeCount = 0;
  let maxActiveCount = 0;
  const capturedCalls = [];

  const mockEngine = http.createServer(async (req, res) => {
    activeCount += 1;
    maxActiveCount = Math.max(maxActiveCount, activeCount);
    try {
      const body = await readHttpBody(req);
      capturedCalls.push({
        url: req.url,
        max_tokens: body.max_tokens,
        messages: body.messages,
      });
      await new Promise((r) => setTimeout(r, 25));

      const stepIdx = capturedCalls.length;
      const replyMap = {
        1: '<think>razonamiento privado 1</think>Plan compacto: paso A y B.',
        2: 'Código implementado según plan.',
        3: 'Revisión final aprobada sin incidencias.',
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: replyMap[stepIdx] || 'ok' } }],
        usage: { prompt_tokens: 20, completion_tokens: 15, total_tokens: 35 },
      }));
    } finally {
      activeCount -= 1;
    }
  });

  await new Promise((resolve) => mockEngine.listen(0, '127.0.0.1', resolve));
  const { port } = mockEngine.address();
  t.after(() => mockEngine.close());

  const coordinator = new SequentialCoordinator({
    engineUrl: `http://127.0.0.1:${port}`,
    model: 'relic-test',
  });

  const result = await coordinator.run([
    {
      role: 'planner',
      systemPrompt: 'SECRET_SYS_PLANNER',
      task: 'RAW_TASK_PLANNER',
      maxTokens: 2048,
    },
    {
      role: 'coder',
      systemPrompt: 'SECRET_SYS_CODER',
      task: 'RAW_TASK_CODER',
      maxTokens: 300,
    },
    {
      role: 'reviewer',
      systemPrompt: 'SECRET_SYS_REVIEWER',
      task: 'RAW_TASK_REVIEWER',
    },
  ]);

  assert.equal(activeCount, 0);
  assert.equal(maxActiveCount, 1, 'activeCount nunca debe superar 1');
  assert.equal(capturedCalls.length, 3);
  assert.equal(result.rolesExecuted, 3);
  assert.equal(result.totalTokensUsed, 105);
  assert.equal(result.finalSummary, 'Revisión final aprobada sin incidencias.');

  // Validar forma de cada paso y que <think> fue eliminado en el resumen
  assert.equal(result.steps[0].role, 'planner');
  assert.equal(result.steps[0].summary, 'Plan compacto: paso A y B.');
  assert.equal(result.steps[0].tokensUsed, 35);
  assert.ok(result.steps[0].durationMs >= 1);

  // Validar tope de maxTokens <= 512
  assert.equal(capturedCalls[0].max_tokens, 512);
  assert.equal(capturedCalls[1].max_tokens, 300);
  assert.equal(capturedCalls[2].max_tokens, 512);

  // Validar aislamiento estricto de contexto y handoff compacto
  for (const call of capturedCalls) {
    assert.equal(call.messages.length, 2, 'Cada rol solo recibe system + user (sin historial crudo)');
  }

  // Rol 2 recibe su propio systemPrompt + task + handoff del rol 1, nunca prompts/tasks del rol 1
  assert.ok(capturedCalls[1].messages[0].content.includes('SECRET_SYS_CODER'));
  assert.ok(!capturedCalls[1].messages[0].content.includes('SECRET_SYS_PLANNER'));
  assert.ok(capturedCalls[1].messages[1].content.includes('RAW_TASK_CODER'));
  assert.ok(capturedCalls[1].messages[1].content.includes('Plan compacto: paso A y B.'));
  assert.ok(!capturedCalls[1].messages[1].content.includes('RAW_TASK_PLANNER'));
  assert.ok(!capturedCalls[1].messages[1].content.includes('razonamiento privado 1'));

  // Rol 3 recibe su propio systemPrompt + task + handoff del rol 2, nunca del rol 1 ni 2 crudos
  assert.ok(capturedCalls[2].messages[0].content.includes('SECRET_SYS_REVIEWER'));
  assert.ok(!capturedCalls[2].messages[0].content.includes('SECRET_SYS_CODER'));
  assert.ok(!capturedCalls[2].messages[0].content.includes('SECRET_SYS_PLANNER'));
  assert.ok(capturedCalls[2].messages[1].content.includes('RAW_TASK_REVIEWER'));
  assert.ok(capturedCalls[2].messages[1].content.includes('Código implementado según plan.'));
  assert.ok(!capturedCalls[2].messages[1].content.includes('RAW_TASK_CODER'));
  assert.ok(!capturedCalls[2].messages[1].content.includes('Plan compacto: paso A y B.'));
});

test('SequentialCoordinator - compactación de handoff largo, límite de 4 roles y timeout por paso', async () => {
  const longOutput = 'X'.repeat(2000);
  const seenPrompts = [];

  const mockFetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    seenPrompts.push(body.messages[1].content);
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: seenPrompts.length === 1 ? longOutput : 'Listo' } }],
        usage: { total_tokens: 10 },
      }),
    };
  };

  const coordinator = new SequentialCoordinator({
    engineUrl: 'http://127.0.0.1:8081',
    fetchClient: mockFetch,
    maxTokensLimit: 256,
    handoffMaxChars: 200,
  });

  const res = await coordinator.run([
    { role: 'a', task: 't1', maxTokens: 512 },
    { role: 'b', task: 't2' },
  ]);
  assert.ok(res.steps[0].summary.length <= 200);
  assert.ok(res.steps[0].summary.endsWith('...'));
  assert.ok(seenPrompts[1].includes(res.steps[0].summary));

  // Más de 4 roles debe fallar con 400
  await assert.rejects(
    () => coordinator.run([
      { role: 'r1', task: 't1' },
      { role: 'r2', task: 't2' },
      { role: 'r3', task: 't3' },
      { role: 'r4', task: 't4' },
      { role: 'r5', task: 't5' },
    ]),
    (err) => err.httpStatus === 400 && err.code === 'MAX_ROLES_EXCEEDED'
  );

  // Timeout por paso debe rechazar con STEP_TIMEOUT (504)
  const slowCoordinator = new SequentialCoordinator({
    engineUrl: 'http://127.0.0.1:8081',
    stepTimeoutMs: 50,
    fetchClient: () => new Promise((resolve) => setTimeout(() => resolve({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'tarde' } }] }),
    }), 250)),
  });

  await assert.rejects(
    () => slowCoordinator.run([{ role: 'slow', task: 't1' }]),
    (err) => err.httpStatus === 504 && err.code === 'STEP_TIMEOUT'
  );
});

test('SequentialCoordinator - allowedTools ejecuta solo herramientas permitidas al rol', async () => {
  const executed = [];
  let callNum = 0;

  const coordinator = new SequentialCoordinator({
    engineUrl: 'http://127.0.0.1:8081',
    allTools: [
      { function: { name: 'read_file', description: 'Lee archivo', parameters: { type: 'object' } } },
      { function: { name: 'write_file', description: 'Escribe archivo', parameters: { type: 'object' } } },
    ],
    executeTool: async (name, args) => {
      executed.push({ name, args });
      return { output: 'contenido-leido' };
    },
    fetchClient: async (_url, init) => {
      callNum += 1;
      const body = JSON.parse(init.body);
      if (callNum === 1) {
        assert.deepEqual(body.tools.map((t) => t.function.name), ['read_file']);
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '<tool_call>{"name":"read_file","arguments":{"path":"a.txt"}}</tool_call>' } }],
          }),
        };
      }
      if (callNum === 2) {
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: 'Resumen con contenido-leido' } }] }),
        };
      }
      // Paso 2 intenta invocar write_file aunque no está permitido
      assert.equal(body.tools, undefined);
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '<tool_call>{"name":"write_file","arguments":{"path":"x"}}</tool_call>' } }],
        }),
      };
    },
  });

  const out = await coordinator.run([
    { role: 'reader', task: 'Lee a.txt', allowedTools: ['read_file'] },
    { role: 'auditor', task: 'Audita sin escribir', allowedTools: [] },
  ]);

  assert.equal(executed.length, 1);
  assert.equal(executed[0].name, 'read_file');
  assert.equal(out.steps[0].summary, 'Resumen con contenido-leido');
});

test('POST /v1/agents/sequential - endpoint autenticado ejecuta roles secuencialmente vía router', async (t) => {
  clearSessionAuthCache();
  let activeCount = 0;
  let maxActiveCount = 0;

  const mockControlPlane = http.createServer((req, res) => {
    if (req.url === '/api/auth/me') {
      if (req.headers.authorization === 'Bearer valid-user-token') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ user: { id: 'usr_seq', role: 'user' } }));
        return;
      }
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const mockEngine = http.createServer(async (req, res) => {
    const body = await readHttpBody(req);
    const userPrompt = body.messages?.[1]?.content || '';
    const isSequentialStep = String(req.url || '').includes('/v1/chat/completions')
      && (userPrompt.includes('Paso 1') || userPrompt.includes('Paso 2'));
    if (isSequentialStep) {
      activeCount += 1;
      maxActiveCount = Math.max(maxActiveCount, activeCount);
    }
    try {
      await new Promise((r) => setTimeout(r, 20));
      const reply = userPrompt.includes('Paso 2')
        ? 'Finalizado tras handoff.'
        : 'Hallazgo inicial.';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: reply } }],
        usage: { total_tokens: 22 },
      }));
    } finally {
      if (isSequentialStep) activeCount -= 1;
    }
  });

  await new Promise((resolve) => mockControlPlane.listen(0, '127.0.0.1', resolve));
  await new Promise((resolve) => mockEngine.listen(0, '127.0.0.1', resolve));
  const cpPort = mockControlPlane.address().port;
  const enginePort = mockEngine.address().port;
  const prevCpUrl = process.env.CONTROL_PLANE_URL;
  const prevUnauth = process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;
  process.env.CONTROL_PLANE_URL = `http://127.0.0.1:${cpPort}`;
  delete process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;

  t.after(() => {
    clearSessionAuthCache();
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
    if (prevUnauth === undefined) delete process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST;
    else process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST = prevUnauth;
    mockControlPlane.close();
    mockEngine.close();
    fs.rmSync('./data/test_seq_sessions.json', { force: true });
    fs.rmSync('./data/test_seq_memory.json', { force: true });
  });

  const router = createRouter({
    sessionStore: new SessionModel('./data/test_seq_sessions.json', 'Base'),
    relicMemoryStore: new MemoryModel('./data/test_seq_memory.json'),
    mcpClient: { isAvailable: () => false, isInitialized: false, getTools: () => [] },
    allTools: [],
    executeTool: async () => ({ content: [{ type: 'text', text: 'ok' }], isError: false }),
    relicEngineUrl: `http://127.0.0.1:${enginePort}`,
  });

  // 1. Sin autenticación -> 401
  const resNoAuth = createMockResponse();
  await router(
    createJsonReq('POST', '/v1/agents/sequential', { roles: [{ role: 'a', task: 't' }] }),
    resNoAuth
  );
  assert.equal(resNoAuth.statusCode, 401);

  // 2. Autenticado con > 4 roles -> 400
  const resTooMany = createMockResponse();
  await router(
    createJsonReq(
      'POST',
      '/v1/agents/sequential',
      { roles: [1, 2, 3, 4, 5].map((n) => ({ role: `r${n}`, task: `t${n}` })) },
      { authorization: 'Bearer valid-user-token' }
    ),
    resTooMany
  );
  assert.equal(resTooMany.statusCode, 400);

  // 3. Autenticado válido -> 200 y ejecución secuencial
  const resOk = createMockResponse();
  await router(
    createJsonReq(
      'POST',
      '/v1/agents/sequential',
      {
        roles: [
          { role: 'analyst', systemPrompt: 'Analiza', task: 'Paso 1' },
          { role: 'synthesizer', systemPrompt: 'Sintetiza', task: 'Paso 2' },
        ],
      },
      { authorization: 'Bearer valid-user-token' }
    ),
    resOk
  );
  assert.equal(resOk.statusCode, 200);
  const payload = JSON.parse(resOk.body);
  assert.equal(payload.ok, true);
  assert.equal(payload.rolesExecuted, 2);
  assert.equal(payload.totalTokensUsed, 44);
  assert.equal(payload.finalSummary, 'Finalizado tras handoff.');
  assert.equal(maxActiveCount, 1);
  assert.equal(activeCount, 0);
});
