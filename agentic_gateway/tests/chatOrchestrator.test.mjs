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

function extractStateEvents(sseOutput) {
  const events = [];
  for (const block of String(sseOutput || '').split('\n\n')) {
    const lines = block.split('\n');
    const eventLine = lines.find((l) => l.startsWith('event: '));
    const dataLine = lines.find((l) => l.startsWith('data: '));
    if (eventLine === 'event: state' && dataLine) {
      events.push(JSON.parse(dataLine.slice(6)));
    }
  }
  return events;
}

test('ChatOrchestratorService - emite event: state transitions (queued -> processing_prompt -> generating -> done)', async () => {
  const encoder = new TextEncoder();
  const sseBody = 'data: {"choices":[{"delta":{"content":"Respuesta lista."}}]}\n\ndata: [DONE]\n\n';
  const mockFetch = async () => ({
    ok: true,
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(sseBody));
        controller.close();
      },
    }),
  });

  const orchestrator = new ChatOrchestratorService({
    sessionStore: createMockSessionStore(),
    memoryStore: null,
    fetchClient: mockFetch,
  });
  const res = createMockResponse();

  await orchestrator.dispatch({
    res,
    payload: { prompt: 'Explica brevemente qué es TCP/IP', sessionId: 's-state-1' },
    conversationalEngineUrl: 'http://127.0.0.1:59990/v1/chat/completions',
  });

  const states = extractStateEvents(res.output());
  assert.deepEqual(states.map((s) => s.state), ['queued', 'processing_prompt', 'generating', 'done']);
  assert.equal(states[0].position, 0);
});

test('ChatOrchestratorService - emite queued position > 0 en concurrencia y error cuando falla inferencia', async () => {
  const encoder = new TextEncoder();
  let releaseFirst;
  const firstGate = new Promise((resolve) => { releaseFirst = resolve; });
  let callIdx = 0;

  const mockFetch = async () => {
    const idx = callIdx++;
    if (idx === 0) await firstGate;
    return {
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n'));
          controller.close();
        },
      }),
    };
  };

  const orchestrator = new ChatOrchestratorService({
    sessionStore: createMockSessionStore(),
    memoryStore: null,
    fetchClient: mockFetch,
  });
  const res1 = createMockResponse();
  const res2 = createMockResponse();

  const p1 = orchestrator.dispatch({
    res: res1,
    payload: { prompt: 'Primera consulta técnica larga', sessionId: 's-q1' },
    conversationalEngineUrl: 'http://127.0.0.1:59990/v1/chat/completions',
  });
  const p2 = orchestrator.dispatch({
    res: res2,
    payload: { prompt: 'Segunda consulta técnica larga', sessionId: 's-q2' },
    conversationalEngineUrl: 'http://127.0.0.1:59990/v1/chat/completions',
  });
  releaseFirst();
  await Promise.all([p1, p2]);

  assert.equal(extractStateEvents(res1.output())[0].position, 0);
  assert.equal(extractStateEvents(res2.output())[0].position, 1);

  const errOrchestrator = new ChatOrchestratorService({
    sessionStore: createMockSessionStore(),
    memoryStore: null,
    fetchClient: async () => ({ ok: false, status: 500, body: null }),
  });
  const errRes = createMockResponse();
  await errOrchestrator.dispatch({
    res: errRes,
    payload: { prompt: 'Consulta que falla en engine', sessionId: 's-err' },
    conversationalEngineUrl: 'http://127.0.0.1:59990/v1/chat/completions',
  });
  assert.deepEqual(
    extractStateEvents(errRes.output()).map((s) => s.state),
    ['queued', 'processing_prompt', 'generating', 'error']
  );
});

test('ContextCompactor - aplica maxMessages y compacta al alcanzar >= 75% con fallback extractivo', async () => {
  const { compactContextIfNeeded } = await import('../services/chat/ContextCompactor.mjs');

  const manyShort = [
    { role: 'system', content: 'Eres un asistente.' },
    ...Array.from({ length: 70 }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: `msg ${i}` })),
  ];
  const capped = await compactContextIfNeeded({ messages: manyShort, maxMessages: 60, contextWindowTokens: 4096 });
  assert.equal(capped.compacted, false);
  assert.equal(capped.messages.length, 61);
  assert.equal(capped.messages[0].role, 'system');
  assert.equal(capped.messages[1].content, 'msg 10');

  const largeHistory = [
    { role: 'system', content: 'Sistema base.' },
    ...Array.from({ length: 8 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `Turno ${i}: ` + 'x'.repeat(380),
    })),
  ];

  let compactingMeta = null;
  const compactedEngine = await compactContextIfNeeded({
    messages: largeHistory,
    contextWindowTokens: 1000,
    thresholdRatio: 0.75,
    engineUrl: 'http://127.0.0.1:59991/v1/chat/completions',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Resumen sintetizado por motor.' } }] }),
    }),
    onCompacting: (meta) => { compactingMeta = meta; },
  });

  assert.equal(compactedEngine.compacted, true);
  assert.ok(compactedEngine.ratio >= 0.75);
  assert.ok(compactingMeta && compactingMeta.ratio >= 0.75);
  assert.equal(compactedEngine.messages.length, 6);
  assert.equal(compactedEngine.messages[0].content, 'Sistema base.');
  assert.equal(compactedEngine.messages[1].content, '[Resumen de contexto previo]: Resumen sintetizado por motor.');
  assert.ok(compactedEngine.messages[2].content.startsWith('Turno 4:'));
  assert.ok(compactedEngine.messages[5].content.startsWith('Turno 7:'));

  const compactedFallback = await compactContextIfNeeded({
    messages: largeHistory,
    contextWindowTokens: 1000,
    thresholdRatio: 0.75,
    engineUrl: 'http://127.0.0.1:59991/v1/chat/completions',
    fetchImpl: async () => { throw new Error('ETIMEDOUT'); },
  });
  assert.equal(compactedFallback.compacted, true);
  assert.equal(compactedFallback.messages.length, 6);
  assert.ok(compactedFallback.messages[1].content.startsWith('[Resumen de contexto previo]: '));
  assert.ok(compactedFallback.messages[1].content.includes('Turno 0:'));
});

test('ChatOrchestratorService - emite compacting ({ usageRatio }) antes de generating cuando ratio >= 0.75', async () => {
  const encoder = new TextEncoder();
  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.stream === false) {
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'Resumen breve.' } }] }),
      };
    }
    return {
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Continuando."}}]}\n\ndata: [DONE]\n\n'));
          controller.close();
        },
      }),
    };
  };

  const orchestrator = new ChatOrchestratorService({
    sessionStore: createMockSessionStore(),
    memoryStore: null,
    fetchClient: mockFetch,
  });
  const res = createMockResponse();
  const messages = Array.from({ length: 8 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `Mensaje ${i} ` + 'a'.repeat(300),
  }));

  await orchestrator.dispatch({
    res,
    payload: { messages, contextWindowTokens: 600, sessionId: 's-compact-1' },
    conversationalEngineUrl: 'http://127.0.0.1:59990/v1/chat/completions',
  });

  const states = extractStateEvents(res.output());
  assert.deepEqual(
    states.map((s) => s.state),
    ['queued', 'processing_prompt', 'compacting', 'generating', 'done']
  );
  const compactEvt = states.find((s) => s.state === 'compacting');
  assert.ok(compactEvt && compactEvt.usageRatio >= 0.75);
});

test('ChatOrchestratorService - emite executing_tool ({ tool }) durante bucle de herramientas', async () => {
  const encoder = new TextEncoder();
  let step = 0;
  const mockFetch = async () => {
    const bodyText = step++ === 0
      ? 'data: {"choices":[{"delta":{"content":"<tool_call>{\\"name\\":\\"nonexistent_test_tool\\",\\"arguments\\":{}}</tool_call>"}}]}\n\ndata: [DONE]\n\n'
      : 'data: {"choices":[{"delta":{"content":"Finalizado tras herramienta."}}]}\n\ndata: [DONE]\n\n';
    return {
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(bodyText));
          controller.close();
        },
      }),
    };
  };

  const orchestrator = new ChatOrchestratorService({
    sessionStore: createMockSessionStore(),
    memoryStore: null,
    fetchClient: mockFetch,
  });
  const res = createMockResponse();

  await orchestrator.dispatch({
    res,
    payload: { prompt: 'Ejecuta herramienta de prueba', sessionId: 's-tool-1' },
    conversationalEngineUrl: 'http://127.0.0.1:59990/v1/chat/completions',
  });

  const states = extractStateEvents(res.output());
  assert.deepEqual(
    states.map((s) => s.state),
    ['queued', 'processing_prompt', 'generating', 'executing_tool', 'generating', 'done']
  );
  const execEvt = states.find((s) => s.state === 'executing_tool');
  assert.equal(execEvt.tool, 'nonexistent_test_tool');
});

test('extractPingFallback - detecta frases naturales y normaliza dominios sin TLD', async () => {
  const { extractPingFallback } = await import('../services/chat/toolCallHelpers.mjs');
  assert.deepEqual(
    extractPingFallback('Hola bro dame la informacion de lo que te salga cuando le haces un ping a youtube'),
    { host: 'youtube.com', count: 3 }
  );
  assert.deepEqual(
    extractPingFallback('latencia a 8.8.8.8'),
    { host: '8.8.8.8', count: 3 }
  );
  assert.deepEqual(
    extractPingFallback('conectividad a cloudflare.com'),
    { host: 'cloudflare.com', count: 3 }
  );
  assert.equal(extractPingFallback('¿Qué es un ping?'), null);
});

test('ToolLoopRunner - max 1 recovery guard en recoverFromPingRefusal', async () => {
  const { ToolLoopRunner } = await import('../services/chat/ToolLoopRunner.mjs');
  const { IntentRouter, CircuitBreaker } = await import('../services/chat/IntentRouter.mjs');

  const encoder = new TextEncoder();
  let llmCalls = 0;
  const mockFetch = async () => {
    llmCalls++;
    const bodyText = 'data: {"choices":[{"delta":{"content":"No tengo acceso a la terminal para ejecutar ping."}}]}\n\ndata: [DONE]\n\n';
    return {
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(bodyText));
          controller.close();
        },
      }),
    };
  };

  const sessionStore = createMockSessionStore();
  const intentRouter = new IntentRouter({ sessionStore, fetchClient: mockFetch });
  const runner = new ToolLoopRunner({
    fetchClient: mockFetch,
    circuitConv: new CircuitBreaker('test-ping-recovery'),
    intentRouter,
    conversationalEngineUrl: 'http://127.0.0.1:59994/v1/chat/completions',
  });

  const res = createMockResponse();
  await runner.run({
    req: null,
    res,
    prompt: '¿Puedes hacer ping a 127.0.0.1?',
    sessionId: null,
    userRole: 'user',
  });

  const output = res.output();
  const toolStartMatches = output.match(/event: tool_start/g) || [];
  assert.equal(toolStartMatches.length, 1, 'Solo debe ejecutarse 1 recuperación por turno');
  assert.equal(llmCalls, 2, 'Step 0 (refusal -> 1 recovery) y Step 1 (sin segunda recuperación)');
});

