import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  pingTool,
  lsTool,
  readFileTool,
  findPathTool,
  portScanTool,
  resolvePortScanApproval,
  sshTool,
  resolveSshApproval,
  truncateOutput,
  MAX_TOOL_OUTPUT_CHARS,
} from '../tools/namedTools.mjs';
import { ModelRegistryStore } from '../services/models/modelRegistryStore.mjs';
import { ChatOrchestratorService } from '../services/ChatOrchestratorService.mjs';
import { SessionModel } from '../models/SessionModel.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';
import { docSearchTool, docReadSectionTool, docStatsTool } from '../tools/docTools.mjs';
import { getEnabledChatTools, setToolEnabled } from '../tools/catalog.mjs';
import { detectHardwareProfile, evaluateRecommendedModel } from '../services/models/hardwareProfiler.mjs';
import { RECOMMENDED_MODELS } from '../services/models/recommendedCatalog.mjs';
import path from 'node:path';
import fs from 'node:fs/promises';

function createMockResponse() {
  const chunks = [];
  return {
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    headers: {},
    chunks,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    writeHead(code, hdrs) {
      this.statusCode = code;
      this.headersSent = true;
      if (hdrs) Object.assign(this.headers, hdrs);
    },
    write(chunk) { chunks.push(chunk); },
    end() { this.writableEnded = true; this.headersSent = true; },
    on() {},
    off() {},
    output() { return chunks.join(''); },
  };
}

function makeSseStreamResponse(tokens) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const tok of tokens) {
        const line = `data: ${JSON.stringify({ choices: [{ delta: { content: tok } }] })}\n\n`;
        controller.enqueue(encoder.encode(line));
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

test('namedTools - truncateOutput recorta a 4000 caracteres y marca truncated', () => {
  const longText = 'A'.repeat(MAX_TOOL_OUTPUT_CHARS + 250);
  const res = truncateOutput(longText);
  assert.equal(res.truncated, true);
  assert.ok(res.text.length < longText.length);
  assert.ok(res.text.includes('salida recortada'));
});

test('namedTools - pingTool rechaza hosts con caracteres peligrosos', async () => {
  const res = await pingTool({ host: 'google.com; whoami', count: 2 });
  assert.equal(res.status, 'error');
  assert.ok(res.output.includes('host inválido'));
});

test('namedTools - lsTool y readFileTool bloquean path traversal y leen en workspace', async () => {
  const ctx = { workspaceRoot: process.cwd(), allowedPaths: [process.cwd()] };
  const lsRes = await lsTool({ path: '.' }, ctx);
  assert.equal(lsRes.status, 'done');
  assert.ok(lsRes.output.includes('package.json'));

  const badLs = await lsTool({ path: '../../..' }, ctx);
  assert.equal(badLs.status, 'error');
  assert.ok(/fuera|permitid|workspace|acceso/i.test(badLs.output));

  const readRes = await readFileTool({ path: 'package.json' }, ctx);
  assert.equal(readRes.status, 'done');
  assert.ok(readRes.output.includes('agentic-gateway'));
});

test('namedTools - portScanTool detecta puerto local abierto y exige aprobación para IP pública', async () => {
  const server = net.createServer((socket) => {
    socket.write('RELIC-BANNER\r\n');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const localScan = await portScanTool({ host: '127.0.0.1', ports: String(port) }, { requestedBy: 'test' });
    assert.equal(localScan.status, 'done');
    assert.ok(localScan.output.includes(`${port}/tcp open`));
  } finally {
    server.close();
  }

  const pubScan = await portScanTool({ host: '8.8.8.8', ports: '53' }, { requestedBy: 'test' });
  assert.equal(pubScan.status, 'approval_required');
  assert.ok(pubScan.approvalId);

  const rejected = await resolvePortScanApproval(pubScan.approvalId, false);
  assert.equal(rejected.status, 'rejected');
});

test('ChatOrchestratorService - bucle multi-paso con stop </tool_call>, SSE tipado y persistencia de parts', async () => {
  const tmpSessions = path.join(process.cwd(), 'data', `test_parts_sessions_${Date.now()}.json`);
  const sessionStore = new SessionModel(tmpSessions, '');
  await sessionStore.init();
  const session = sessionStore.create({ title: 'Test Parts' });

  const capturedBodies = [];
  let turn = 0;
  const mockFetch = async (_url, opts) => {
    if (String(_url).endsWith('/api/user/quota/check')) {
      return { ok: true, async json() { return { allowed: true }; } };
    }
    capturedBodies.push(JSON.parse(opts.body));
    turn++;
    if (turn === 1) {
      // Simula corte por stop: ['</tool_call>'] sin etiqueta de cierre
      return makeSseStreamResponse(['Voy a listar.', '<tool_call>{"name":"ls","arguments":{"path":"."}}']);
    }
    return makeSseStreamResponse(['Listo, ', 'encontré package.json.']);
  };

  const orchestrator = new ChatOrchestratorService(sessionStore, null, { fetchClient: mockFetch });
  orchestrator.modelPolicyGuard.resolveActiveModelState = async () => ({
    activeModelId: 'test-model',
    hasActiveModel: true,
    modelSettings: { allowedPaths: [process.cwd()] },
  });
  orchestrator.modelPolicyGuard.fetchUserConfig = async () => ({ role: 'admin', config: {} });
  const res = createMockResponse();

  await orchestrator.dispatch({
    req: { headers: { authorization: 'Bearer test-admin' } },
    res,
    payload: {
      prompt: 'lista los archivos del proyecto',
      sessionId: session.id,
      allowedPaths: [process.cwd()],
    },
  });

  const sseOut = res.output();
  assert.ok(sseOut.includes('event: tool_start'));
  assert.ok(sseOut.includes('event: tool_end'));
  assert.ok(sseOut.includes('event: text'));
  assert.ok(sseOut.includes('event: done'));
  assert.ok(!sseOut.includes('"delta":"<tool_call>'));

  // Verifica que en el turno 2 se re-añadió </tool_call> y el mensaje role:'tool'
  assert.equal(capturedBodies.length, 2);
  const turn2Msgs = capturedBodies[1].messages;
  const assistantToolMsg = turn2Msgs.find((m) => m.role === 'assistant');
  assert.ok(assistantToolMsg.content.endsWith('</tool_call>'));
  const toolResultMsg = turn2Msgs.find((m) => m.role === 'tool');
  assert.ok(toolResultMsg.content.includes('package.json'));

  // Verifica persistencia de parts en SessionModel
  const savedSession = sessionStore.get(session.id);
  const lastAssistant = savedSession.messages.filter((m) => m.role === 'assistant').pop();
  assert.ok(Array.isArray(lastAssistant.parts));
  assert.equal(lastAssistant.parts[0].type, 'text');
  assert.equal(lastAssistant.parts[1].type, 'tool');
  assert.equal(lastAssistant.parts[1].name, 'ls');
  assert.equal(lastAssistant.parts[1].status, 'done');
  assert.equal(lastAssistant.parts[2].type, 'text');

  sessionStore.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
});

test('ModelRegistryStore & findPathTool - persiste allowedPaths y busca carpetas dentro de raíces permitidas', async () => {
  const tmpModels = path.join(process.cwd(), 'data', `test_models_paths_${Date.now()}`);
  const store = new ModelRegistryStore(tmpModels);
  const targetParent = path.resolve(process.cwd(), '..');
  const saved = await store.updateModelSettings('qwen2.5-1.5b', {
    allowedPaths: [targetParent],
  });
  assert.deepEqual(saved.allowedPaths, [targetParent]);

  const loaded = await store.getModelSettings('qwen2.5-1.5b');
  assert.deepEqual(loaded.allowedPaths, [targetParent]);

  const found = await findPathTool({ name: 'agentic_gateway' }, { allowedPaths: loaded.allowedPaths });
  assert.equal(found.status, 'done');
  assert.ok(found.output.includes('agentic_gateway'));
  assert.ok(found.output.includes('cd "'));

  await fs.rm(tmpModels, { recursive: true, force: true }).catch(() => {});
});

test('docTools - docStats, docSearch (BM25) y docReadSection analizan sin leer todo el archivo al LLM', async () => {
  const stats = await docStatsTool({ path: 'README.md' }, { workspaceRoot: process.cwd() });
  assert.equal(stats.status, 'done');
  assert.ok(stats.output.includes('Líneas:'));

  const search = await docSearchTool({ path: 'package.json', query: 'agentic gateway test', top_k: 2 }, { workspaceRoot: process.cwd() });
  assert.equal(search.status, 'done');
  assert.ok(search.output.includes('BM25:'));

  const section = await docReadSectionTool({ path: 'package.json', start_line: 1, end_line: 5 }, { workspaceRoot: process.cwd() });
  assert.equal(section.status, 'done');
  assert.ok(section.output.includes('1: {'));
});

test('hardwareProfiler - ajusta cuantización Q4 y marca AVX2/RAM según el equipo', () => {
  const officeHw = detectHardwareProfile({
    cpuModel: 'Intel(R) Core(TM) i3-10100 CPU @ 3.60GHz',
    logicalCores: 4,
    totalMemBytes: 8 * 1024 ** 3,
    freeMemBytes: 3.2 * 1024 ** 3,
    avx2: true,
  });
  assert.equal(officeHw.generation, 10);
  assert.equal(officeHw.recommendedThreads, 3);

  const qwen15b = RECOMMENDED_MODELS.find((m) => m.id === 'qwen2.5-1.5b-instruct');
  const fit15b = evaluateRecommendedModel(qwen15b, officeHw);
  assert.equal(fit15b.recommendedQuant, 'q4_0_4x4');
  assert.equal(fit15b.fitStatus, 'optimal');

  const noAvxHw = detectHardwareProfile({
    cpuModel: 'Intel(R) Celeron(R) N4020 CPU',
    logicalCores: 2,
    totalMemBytes: 4 * 1024 ** 3,
    freeMemBytes: 1.8 * 1024 ** 3,
    avx2: false,
  });
  const fitNoAvx = evaluateRecommendedModel(qwen15b, noAvxHw);
  assert.equal(fitNoAvx.fitStatus, 'no_avx2');
});

test('sshTool - restringe a IP privada, exige aprobación Nivel 2 y rechaza comandos peligrosos', async () => {
  const pubSsh = await sshTool({ host: '8.8.8.8', user: 'admin', command: 'uptime' });
  assert.equal(pubSsh.status, 'error');
  assert.ok(pubSsh.output.includes('red local/privada'));

  const badCmd = await sshTool({ host: '127.0.0.1', user: 'admin', command: 'rm -rf /' });
  assert.equal(badCmd.status, 'error');
  assert.ok(badCmd.output.includes('bloqueado'));

  const localSsh = await sshTool({ host: '127.0.0.1', user: 'nicolas', command: 'uname -a', port: 22 });
  assert.equal(localSsh.status, 'approval_required');
  assert.ok(localSsh.approvalId);

  const rejected = await resolveSshApproval(localSsh.approvalId, false);
  assert.equal(rejected.status, 'rejected');
});

test('ChatOrchestratorService - relic_memorize guarda en MemoryModel y el siguiente turno lo inyecta en system prompt', async () => {
  setToolEnabled('relic_memorize', true);
  const tmpSessions = path.join(process.cwd(), 'data', `test_mem_sessions_${Date.now()}.json`);
  const tmpMemory = path.join(process.cwd(), 'data', `test_mem_store_${Date.now()}.json`);
  const sessionStore = new SessionModel(tmpSessions, '');
  const memoryStore = new MemoryModel(tmpMemory);
  await sessionStore.init();
  await memoryStore.init();
  const session = sessionStore.create({ title: 'Test Memory' });

  const capturedPayloads = [];
  let turn = 0;
  const mockFetch = async (_url, opts) => {
    if (!String(_url).includes('/v1/chat/completions')) {
      return { ok: true, status: 200, json: async () => ({ skills: [] }) };
    }
    capturedPayloads.push(JSON.parse(opts.body));
    turn++;
    if (turn === 1) {
      return makeSseStreamResponse([
        '<tool_call>{"name":"relic_memorize","arguments":{"topic":"Preferencias","conclusion":"Al usuario le gusta el helado"}}',
      ]);
    }
    return makeSseStreamResponse(['¡Guardado! Recordaré que te gusta el helado.']);
  };

  const orchestrator = new ChatOrchestratorService(sessionStore, memoryStore, { fetchClient: mockFetch });
  orchestrator.modelPolicyGuard.resolveActiveModelState = async () => ({
    activeModelId: 'test-model',
    hasActiveModel: true,
    modelSettings: { enableRelicAgent: true, allowedPaths: [process.cwd()] },
  });
  orchestrator.modelPolicyGuard.fetchUserConfig = async () => ({ role: 'admin', config: { enableRelicAgent: true } });
  const res1 = createMockResponse();
  await orchestrator.dispatch({
    req: { headers: { authorization: 'Bearer test-admin' } },
    res: res1,
    payload: { prompt: 'Recuerda que me gusta el helado', sessionId: session.id, tools: ['relic_memorize'] },
  });

  assert.equal(memoryStore.getAll().length, 1);
  assert.equal(memoryStore.getAll()[0].conclusion, 'Al usuario le gusta el helado');

  // Turno nuevo: verificar que el system prompt ya incluye la memoria persistida
  const res2 = createMockResponse();
  await orchestrator.dispatch({
    res: res2,
    payload: { prompt: '¿Qué sabor o postre me gusta?', sessionId: session.id },
  });

  const lastCallMessages = capturedPayloads[capturedPayloads.length - 1].messages || [];
  const allContent = lastCallMessages.map(m => String(m?.content || '')).join('\n');
  assert.ok(allContent.includes('Al usuario le gusta el helado'));

  setToolEnabled('relic_memorize', false);
  sessionStore.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
  await fs.rm(tmpMemory, { force: true }).catch(() => {});
});

test('ChatOrchestratorService - soporta JSON crudo {"tool","args"} sin filtrar JSON al chat y sin forzar tools al C99', async () => {
  assert.ok(getEnabledChatTools().length >= 11);

  const tmpSessions = path.join(process.cwd(), 'data', `test_rawjson_sessions_${Date.now()}.json`);
  const sessionStore = new SessionModel(tmpSessions, '');
  await sessionStore.init();
  const session = sessionStore.create({ title: 'Test Raw JSON' });

  const capturedPayloads = [];
  let turn = 0;
  const mockFetch = async (_url, opts) => {
    capturedPayloads.push(JSON.parse(opts.body));
    turn++;
    if (turn === 1) {
      return makeSseStreamResponse(['{"args":{"path":"."},"tool":"ls"}']);
    }
    return makeSseStreamResponse(['Usa cd Desktop en tu terminal.']);
  };

  const orchestrator = new ChatOrchestratorService(sessionStore, null, { fetchClient: mockFetch });
  const res = createMockResponse();
  await orchestrator.dispatch({
    res,
    payload: { prompt: 'Lista el directorio actual', sessionId: session.id },
  });

  const sseOut = res.output();
  assert.ok(sseOut.includes('event: tool_start'));
  assert.ok(sseOut.includes('event: tool_end'));
  assert.ok(!sseOut.includes('"delta":"{'));
  assert.ok(Array.isArray(capturedPayloads[0].tools) || capturedPayloads[0].tools === undefined);

  sessionStore.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
});

test('ModelRegistryStore & findPathTool - persiste allowedPaths y busca carpetas dentro de raíces permitidas', async () => {
  const tmpModels = path.join(process.cwd(), 'data', `test_models_paths_${Date.now()}`);
  const store = new ModelRegistryStore(tmpModels);
  const targetParent = path.resolve(process.cwd(), '..');
  const saved = await store.updateModelSettings('qwen2.5-1.5b', {
    allowedPaths: [targetParent],
  });
  assert.deepEqual(saved.allowedPaths, [targetParent]);

  const loaded = await store.getModelSettings('qwen2.5-1.5b');
  assert.deepEqual(loaded.allowedPaths, [targetParent]);

  const found = await findPathTool({ name: 'agentic_gateway' }, { allowedPaths: loaded.allowedPaths });
  assert.equal(found.status, 'done');
  assert.ok(found.output.includes('agentic_gateway'));
  assert.ok(found.output.includes('cd "'));

  await fs.rm(tmpModels, { recursive: true, force: true }).catch(() => {});
});

test('ChatOrchestratorService - rechaza herramienta no permitida en allowlist', async () => {
  const tmpSessions = path.join(process.cwd(), 'data', `test_deny_sessions_${Date.now()}.json`);
  const sessionStore = new SessionModel(tmpSessions, '');
  await sessionStore.init();
  const session = sessionStore.create({ title: 'Test Deny' });

  let turn = 0;
  const mockFetch = async () => {
    turn++;
    if (turn === 1) {
      return makeSseStreamResponse(['<tool_call>{"name":"rm_rf_root","arguments":{}}']);
    }
    return makeSseStreamResponse(['No está permitida.']);
  };

  const orchestrator = new ChatOrchestratorService(sessionStore, null, { fetchClient: mockFetch });
  const res = createMockResponse();

  await orchestrator.dispatch({
    res,
    payload: { prompt: 'borra todo', sessionId: session.id },
  });

  const sseOut = res.output();
  assert.ok(sseOut.includes('"status":"error"'));
  assert.ok(sseOut.includes('herramienta no permitida'));

  sessionStore.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
});

test('ModelRegistryStore & findPathTool - persiste allowedPaths y busca carpetas dentro de raíces permitidas', async () => {
  const tmpModels = path.join(process.cwd(), 'data', `test_models_paths_${Date.now()}`);
  const store = new ModelRegistryStore(tmpModels);
  const targetParent = path.resolve(process.cwd(), '..');
  const saved = await store.updateModelSettings('qwen2.5-1.5b', {
    allowedPaths: [targetParent],
  });
  assert.deepEqual(saved.allowedPaths, [targetParent]);

  const loaded = await store.getModelSettings('qwen2.5-1.5b');
  assert.deepEqual(loaded.allowedPaths, [targetParent]);

  const found = await findPathTool({ name: 'agentic_gateway' }, { allowedPaths: loaded.allowedPaths });
  assert.equal(found.status, 'done');
  assert.ok(found.output.includes('agentic_gateway'));
  assert.ok(found.output.includes('cd "'));

  await fs.rm(tmpModels, { recursive: true, force: true }).catch(() => {});
});

test('docTools - docStats, docSearch (BM25) y docReadSection analizan sin leer todo el archivo al LLM', async () => {
  const stats = await docStatsTool({ path: 'README.md' }, { workspaceRoot: process.cwd() });
  assert.equal(stats.status, 'done');
  assert.ok(stats.output.includes('Líneas:'));

  const search = await docSearchTool({ path: 'package.json', query: 'agentic gateway test', top_k: 2 }, { workspaceRoot: process.cwd() });
  assert.equal(search.status, 'done');
  assert.ok(search.output.includes('BM25:'));

  const section = await docReadSectionTool({ path: 'package.json', start_line: 1, end_line: 5 }, { workspaceRoot: process.cwd() });
  assert.equal(section.status, 'done');
  assert.ok(section.output.includes('1: {'));
});

test('hardwareProfiler - ajusta cuantización Q4 y marca AVX2/RAM según el equipo', () => {
  const officeHw = detectHardwareProfile({
    cpuModel: 'Intel(R) Core(TM) i3-10100 CPU @ 3.60GHz',
    logicalCores: 4,
    totalMemBytes: 8 * 1024 ** 3,
    freeMemBytes: 3.2 * 1024 ** 3,
    avx2: true,
  });
  assert.equal(officeHw.generation, 10);
  assert.equal(officeHw.recommendedThreads, 3);

  const qwen15b = RECOMMENDED_MODELS.find((m) => m.id === 'qwen2.5-1.5b-instruct');
  const fit15b = evaluateRecommendedModel(qwen15b, officeHw);
  assert.equal(fit15b.recommendedQuant, 'q4_0_4x4');
  assert.equal(fit15b.fitStatus, 'optimal');

  const noAvxHw = detectHardwareProfile({
    cpuModel: 'Intel(R) Celeron(R) N4020 CPU',
    logicalCores: 2,
    totalMemBytes: 4 * 1024 ** 3,
    freeMemBytes: 1.8 * 1024 ** 3,
    avx2: false,
  });
  const fitNoAvx = evaluateRecommendedModel(qwen15b, noAvxHw);
  assert.equal(fitNoAvx.fitStatus, 'no_avx2');
});

test('sshTool - restringe a IP privada, exige aprobación Nivel 2 y rechaza comandos peligrosos', async () => {
  const pubSsh = await sshTool({ host: '8.8.8.8', user: 'admin', command: 'uptime' });
  assert.equal(pubSsh.status, 'error');
  assert.ok(pubSsh.output.includes('red local/privada'));

  const badCmd = await sshTool({ host: '127.0.0.1', user: 'admin', command: 'rm -rf /' });
  assert.equal(badCmd.status, 'error');
  assert.ok(badCmd.output.includes('bloqueado'));

  const localSsh = await sshTool({ host: '127.0.0.1', user: 'nicolas', command: 'uname -a', port: 22 });
  assert.equal(localSsh.status, 'approval_required');
  assert.ok(localSsh.approvalId);

  const rejected = await resolveSshApproval(localSsh.approvalId, false);
  assert.equal(rejected.status, 'rejected');
});

test('ChatOrchestratorService - relic_memorize guarda en MemoryModel y el siguiente turno lo inyecta en system prompt', async () => {
  setToolEnabled('relic_memorize', true);
  const tmpSessions = path.join(process.cwd(), 'data', `test_mem_sessions_${Date.now()}.json`);
  const tmpMemory = path.join(process.cwd(), 'data', `test_mem_store_${Date.now()}.json`);
  const sessionStore = new SessionModel(tmpSessions, '');
  const memoryStore = new MemoryModel(tmpMemory);
  await sessionStore.init();
  await memoryStore.init();
  const session = sessionStore.create({ title: 'Test Memory' });

  const capturedPayloads = [];
  let turn = 0;
  const mockFetch = async (_url, opts) => {
    if (!String(_url).includes('/v1/chat/completions')) {
      return { ok: true, status: 200, json: async () => ({ skills: [] }) };
    }
    capturedPayloads.push(JSON.parse(opts.body));
    turn++;
    if (turn === 1) {
      return makeSseStreamResponse([
        '<tool_call>{"name":"relic_memorize","arguments":{"topic":"Preferencias","conclusion":"Al usuario le gusta el helado"}}',
      ]);
    }
    return makeSseStreamResponse(['¡Guardado! Recordaré que te gusta el helado.']);
  };

  const orchestrator = new ChatOrchestratorService(sessionStore, memoryStore, { fetchClient: mockFetch });
  orchestrator.modelPolicyGuard.resolveActiveModelState = async () => ({
    activeModelId: 'test-model',
    hasActiveModel: true,
    modelSettings: { enableRelicAgent: true, allowedPaths: [process.cwd()] },
  });
  orchestrator.modelPolicyGuard.fetchUserConfig = async () => ({ role: 'admin', config: { enableRelicAgent: true } });
  const res1 = createMockResponse();
  await orchestrator.dispatch({
    req: { headers: { authorization: 'Bearer test-admin' } },
    res: res1,
    payload: { prompt: 'Recuerda que me gusta el helado', sessionId: session.id, tools: ['relic_memorize'] },
  });

  assert.equal(memoryStore.getAll().length, 1);
  assert.equal(memoryStore.getAll()[0].conclusion, 'Al usuario le gusta el helado');

  // Turno nuevo: verificar que el system prompt ya incluye la memoria persistida
  const res2 = createMockResponse();
  await orchestrator.dispatch({
    res: res2,
    payload: { prompt: '¿Qué sabor o postre me gusta?', sessionId: session.id },
  });

  const lastCallMessages = capturedPayloads[capturedPayloads.length - 1].messages || [];
  const allContent = lastCallMessages.map(m => String(m?.content || '')).join('\n');
  assert.ok(allContent.includes('Al usuario le gusta el helado'));

  setToolEnabled('relic_memorize', false);
  sessionStore.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
  await fs.rm(tmpMemory, { force: true }).catch(() => {});
});

test('ChatOrchestratorService - soporta JSON crudo {"tool","args"} sin filtrar JSON al chat y sin forzar tools al C99', async () => {
  assert.ok(getEnabledChatTools().length >= 11);

  const tmpSessions = path.join(process.cwd(), 'data', `test_rawjson_sessions_${Date.now()}.json`);
  const sessionStore = new SessionModel(tmpSessions, '');
  await sessionStore.init();
  const session = sessionStore.create({ title: 'Test Raw JSON' });

  const capturedPayloads = [];
  let turn = 0;
  const mockFetch = async (_url, opts) => {
    capturedPayloads.push(JSON.parse(opts.body));
    turn++;
    if (turn === 1) {
      return makeSseStreamResponse(['{"args":{"path":"."},"tool":"ls"}']);
    }
    return makeSseStreamResponse(['Usa cd Desktop en tu terminal.']);
  };

  const orchestrator = new ChatOrchestratorService(sessionStore, null, { fetchClient: mockFetch });
  const res = createMockResponse();
  await orchestrator.dispatch({
    res,
    payload: { prompt: 'Lista el directorio actual', sessionId: session.id },
  });

  const sseOut = res.output();
  assert.ok(sseOut.includes('event: tool_start'));
  assert.ok(sseOut.includes('event: tool_end'));
  assert.ok(!sseOut.includes('"delta":"{'));
  assert.ok(Array.isArray(capturedPayloads[0].tools) || capturedPayloads[0].tools === undefined);

  sessionStore.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
});

test('ModelRegistryStore & findPathTool - persiste allowedPaths y busca carpetas dentro de raíces permitidas', async () => {
  const tmpModels = path.join(process.cwd(), 'data', `test_models_paths_${Date.now()}`);
  const store = new ModelRegistryStore(tmpModels);
  const targetParent = path.resolve(process.cwd(), '..');
  const saved = await store.updateModelSettings('qwen2.5-1.5b', {
    allowedPaths: [targetParent],
  });
  assert.deepEqual(saved.allowedPaths, [targetParent]);

  const loaded = await store.getModelSettings('qwen2.5-1.5b');
  assert.deepEqual(loaded.allowedPaths, [targetParent]);

  const found = await findPathTool({ name: 'agentic_gateway' }, { allowedPaths: loaded.allowedPaths });
  assert.equal(found.status, 'done');
  assert.ok(found.output.includes('agentic_gateway'));
  assert.ok(found.output.includes('cd "'));

  await fs.rm(tmpModels, { recursive: true, force: true }).catch(() => {});
});
