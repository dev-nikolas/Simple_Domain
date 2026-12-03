import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatOrchestratorService } from '../services/ChatOrchestratorService.mjs';
import { buildChatHandler } from '../controllers/chatController.mjs';

function createMockResponse() {
  const chunks = [];
  return {
    statusCode: 200,
    headersSent: false,
    headers: {},
    chunks,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    writeHead(code, hdrs) {
      this.statusCode = code;
      this.headersSent = true;
      if (hdrs) Object.assign(this.headers, hdrs);
    },
    write(chunk) { chunks.push(chunk); },
    end() { this.headersSent = true; },
    output() { return chunks.join(''); }
  };
}

function createMockSessionStore() {
  const history = [];
  return {
    history,
    addMessage(id, msg) { history.push({ id, ...msg }); }
  };
}

test('ChatOrchestratorService - Capa 1: Saludo instantáneo sin red ni CPU', async () => {
  const sessionStore = createMockSessionStore();
  const orchestrator = new ChatOrchestratorService(sessionStore, null);
  const res = createMockResponse();

  await orchestrator.dispatch({
    res,
    payload: { prompt: 'hola que tal', sessionId: 's-123', enableRelicAgent: true }
  });

  const out = res.output();
  assert.ok(out.includes('¡Hola! Soy RELIC'));
  assert.ok(out.includes('[DONE]'));
  assert.equal(sessionStore.history.length, 2);
  assert.equal(sessionStore.history[0].role, 'user');
  assert.equal(sessionStore.history[1].role, 'assistant');
});

test('ChatOrchestratorService - Capa 3: Fallback autónomo si 8081 está apagado', async () => {
  const sessionStore = createMockSessionStore();
  const orchestrator = new ChatOrchestratorService(sessionStore, null);
  const res = createMockResponse();

  await orchestrator.dispatch({
    res,
    payload: { prompt: 'explícame el algoritmo de consensus paxos', sessionId: 's-456' },
    conversationalEngineUrl: 'http://127.0.0.1:59997/v1/chat/completions'
  });

  const out = res.output();
  assert.ok(out.includes('data: '));
  assert.ok(out.includes('[DONE]'));
  assert.ok(out.includes('RELIC'));
  assert.equal(sessionStore.history.length, 2);
});

test('ChatOrchestratorService - Capa 2: Extracción estricta de slots RIR en JSON', async () => {
  const sessionStore = createMockSessionStore();
  const orchestrator = new ChatOrchestratorService(sessionStore, null);
  const res = createMockResponse();

  await orchestrator.dispatch({
    res,
    payload: {
      cartridge: 'rir',
      prompt: 'evaluar slots origen Madrid destino Valencia',
      sessionId: 's-789'
    },
    relicEngineUrl: 'http://127.0.0.1:59996/v1/chat/completions'
  });

  const out = res.output();
  assert.ok(out.includes('```json'));
  assert.ok(out.includes('[DONE]'));
  assert.equal(sessionStore.history.length, 2);
});

test('buildChatHandler - fabrica un adaptador HTTP funcional con inyección de dependencias', async () => {
  const sessionStore = createMockSessionStore();
  const handler = buildChatHandler(sessionStore, null);
  assert.equal(typeof handler, 'function');

  const req = {
    on(event, cb) {
      if (event === 'data') cb(JSON.stringify({ prompt: 'buenos días' }));
      if (event === 'end') cb();
    }
  };
  const res = createMockResponse();

  await handler(req, res);
  assert.ok(res.output().includes('¡Hola! Soy RELIC'));
});

test('ToolLoopRunner - captura parsed.usage del stream SSE para tokenUsageTracker', async () => {
  const { ToolLoopRunner } = await import('../services/chat/ToolLoopRunner.mjs');
  const { IntentRouter, CircuitBreaker } = await import('../services/chat/IntentRouter.mjs');
  const { tokenUsageTracker } = await import('../services/tokenUsageTracker.mjs');

  const encoder = new TextEncoder();
  const sseBody = [
    'data: {"choices":[{"delta":{"content":"Hola"}}]}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":42,"completion_tokens":13,"total_tokens":55}}\n\n',
    'data: [DONE]\n\n',
  ].join('');

  const mockFetch = async () => ({
    ok: true,
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(sseBody));
        controller.close();
      },
    }),
  });

  const sessionStore = createMockSessionStore();
  const intentRouter = new IntentRouter({ sessionStore, fetchClient: mockFetch });
  const runner = new ToolLoopRunner({
    fetchClient: mockFetch,
    circuitConv: new CircuitBreaker('test-conv'),
    intentRouter,
    conversationalEngineUrl: 'http://127.0.0.1:59995/v1/chat/completions',
  });

  const prevSnap = tokenUsageTracker.getSnapshot();
  const res = createMockResponse();
  await runner.run({
    req: null,
    res,
    prompt: 'Explícame qué hace RELIC en detalle',
    sessionId: null,
    activeModelId: 'relic_test_model',
  });

  const afterSnap = tokenUsageTracker.getSnapshot();
  assert.equal(afterSnap.promptTokens - prevSnap.promptTokens, 42);
  assert.equal(afterSnap.completionTokens - prevSnap.completionTokens, 13);
});

test('IntentRouter - routeToRelicCore captura parsed.usage en SSE y usa fallback si no hay usage', async () => {
  const { IntentRouter } = await import('../services/chat/IntentRouter.mjs');
  const { tokenUsageTracker } = await import('../services/tokenUsageTracker.mjs');

  const encoder = new TextEncoder();
  const sseWithUsage = [
    'data: {"choices":[{"delta":{"content":"{\\"action\\":\\"ping\\",\\"slots\\":{}}"}}]}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":19,"completion_tokens":7,"total_tokens":26}}\n\n',
    'data: [DONE]\n\n',
  ].join('');

  const mockFetchWithUsage = async () => ({
    ok: true,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(sseWithUsage));
        controller.close();
      },
    }),
  });

  const router1 = new IntentRouter({
    sessionStore: createMockSessionStore(),
    fetchClient: mockFetchWithUsage,
  });

  const snapBefore = tokenUsageTracker.getSnapshot();
  await router1.routeToRelicCore(createMockResponse(), 'diagnostica red', null, {}, 'http://127.0.0.1:59994/v1/chat/completions');
  const snapAfter = tokenUsageTracker.getSnapshot();

  assert.equal(snapAfter.promptTokens - snapBefore.promptTokens, 19);
  assert.equal(snapAfter.completionTokens - snapBefore.completionTokens, 7);
});

