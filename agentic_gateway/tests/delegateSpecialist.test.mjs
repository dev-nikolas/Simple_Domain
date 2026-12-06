import test from 'node:test';
import assert from 'node:assert/strict';
import { SpecialistRunner } from '../services/chat/SpecialistRunner.mjs';

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('SpecialistRunner aísla sesión/contexto y fuerza no-insert en motor local', async () => {
  const calls = [];
  const fetchClient = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    return jsonResponse({
      choices: [{ message: { content: JSON.stringify({ summary: 'ok aislado', deliverables: ['d1'], evidence: ['e1'] }) } }],
    });
  };

  const runner = new SpecialistRunner({
    fetchClient,
    runtimeTargetManager: {
      getLocalEngineUrl: () => 'http://127.0.0.1:8080',
      getCloudAuthHeaders: () => ({ Authorization: 'Bearer X' }),
      getCloudEndpoints: () => [],
    },
    modelRegistryStore: { readRegistry: async () => ({}) },
    allTools: [],
    mcpClient: null,
    defaultModel: 'local-test',
  });

  const receipt = await runner.run(
    { goal: 'Resume esto', domain: 'docs', inputs: { context_notes: 'ctx' }, constraints: { read_only: true } },
    { userRole: 'user' }
  );

  assert.equal(receipt.status, 'completed');
  assert.equal(receipt.summary, 'ok aislado');
  assert.match(String(receipt.task_id), /^tsk_/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:8080/v1/chat/completions');
  assert.equal(calls[0].opts.headers['X-Relic-Cache-Policy'], 'no-insert');
  assert.equal(calls[0].body.messages.length, 2);
  assert.equal(calls[0].body.messages[0].role, 'system');
  assert.equal(calls[0].body.messages[1].role, 'user');
});

test('SpecialistRunner trunca summary y recibo total <= 8KB', async () => {
  const long = 'x'.repeat(5000);
  const bigArr = Array.from({ length: 50 }, () => ({ k: 'v'.repeat(500) }));
  const fetchClient = async () => jsonResponse({
    choices: [{ message: { content: JSON.stringify({ summary: long, deliverables: bigArr, evidence: bigArr }) } }],
  });
  const runner = new SpecialistRunner({
    fetchClient,
    runtimeTargetManager: { getLocalEngineUrl: () => 'http://127.0.0.1:8080', getCloudEndpoints: () => [] },
    modelRegistryStore: { readRegistry: async () => ({}) },
    allTools: [],
    defaultModel: 'local-test',
  });

  const receipt = await runner.run({ goal: 'haz algo', domain: 'general' }, { userRole: 'user' });
  assert.equal(receipt.status, 'completed');
  assert.ok(receipt.summary.length <= 1200);
  const bytes = Buffer.byteLength(JSON.stringify(receipt), 'utf8');
  assert.ok(bytes <= 8192, `receipt demasiado grande: ${bytes}`);
  assert.equal(receipt.truncated, true);
});

test('SpecialistRunner bloquea recursión delegate_specialist_task', async () => {
  let callCount = 0;
  const bodies = [];
  const fetchClient = async (_url, opts) => {
    callCount++;
    const body = JSON.parse(opts.body);
    bodies.push(body);
    if (callCount === 1) {
      return jsonResponse({
        choices: [{ message: { content: '<tool_call>{"name":"delegate_specialist_task","arguments":{"goal":"loop","domain":"x"}}</tool_call>' } }],
      });
    }
    return jsonResponse({
      choices: [{ message: { content: JSON.stringify({ summary: 'sin recursion', deliverables: [], evidence: [] }) } }],
    });
  };

  const runner = new SpecialistRunner({
    fetchClient,
    runtimeTargetManager: { getLocalEngineUrl: () => 'http://127.0.0.1:8080', getCloudEndpoints: () => [] },
    modelRegistryStore: { readRegistry: async () => ({}) },
    allTools: [
      { function: { name: 'delegate_specialist_task', description: 'x', parameters: { type: 'object', properties: {} } } },
      { function: { name: 'ping', description: 'ping', parameters: { type: 'object', properties: { host: { type: 'string' } } } } },
    ],
    defaultModel: 'local-test',
  });

  const receipt = await runner.run({ goal: 'prueba', domain: 'test' }, { userRole: 'user' });
  assert.equal(receipt.status, 'completed');
  assert.equal(receipt.summary, 'sin recursion');
  assert.ok(callCount >= 2, 'debe haber segundo paso tras bloquear recursión');
  const secondMsgs = bodies[1].messages;
  const toolObservation = secondMsgs.find((m) =>
    (m.role === 'tool' || m.role === 'user') &&
    /recursive delegation is not allowed|RECURSION_BLOCKED|herramienta no permitida|delegate_specialist_task blocked/i.test(String(m.content))
  );
  assert.ok(toolObservation, 'debe existir observación de bloqueo de recursión');
});
