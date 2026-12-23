import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';

import {
  buildEnvironmentGrounding,
  buildDynamicTurnContext,
} from '../services/chat/environmentGrounding.mjs';
import {
  buildImmutableSystemPrompt,
  buildRequestContext,
  resolveToolProfile,
  TOOL_PROFILE,
} from '../services/chat/toolCallHelpers.mjs';
import { createRouter } from '../routes/router.mjs';
import {
  checkRateLimit,
  extractClientKey,
  getRateLimitMemorySize,
  resetSecurityGuardState,
  acquireStreamSlot,
  releaseStreamSlot,
  getActiveStreamsCount,
} from '../middleware/securityGuard.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { SseEventEmitter, createSseEventEmitter } from '../services/chat/SseEventEmitter.mjs';
import {
  RelicFileExplorerService,
  MAX_UPLOAD_FILE_BYTES,
} from '../services/fs/RelicFileExplorerService.mjs';
import { createGatewayHeartbeat } from '../services/gatewayHeartbeat.mjs';
import { ModelJobManager } from '../services/models/modelJobManager.mjs';
import { setCorsHeaders } from '../views/jsonView.mjs';
import { ToolLoopRunner } from '../services/chat/ToolLoopRunner.mjs';
import { CircuitBreaker } from '../services/chat/IntentRouter.mjs';

function createMockRes() {
  const res = new EventEmitter();
  res.statusCode = 200;
  res.headers = {};
  res.headersSent = false;
  res.writableEnded = false;
  res.destroyed = false;
  res.writable = true;
  res.writableLength = 0;
  res.chunks = [];
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.writeHead = (code, hdrs) => {
    res.statusCode = code;
    res.headersSent = true;
    if (hdrs) Object.entries(hdrs).forEach(([k, v]) => { res.headers[k.toLowerCase()] = v; });
  };
  res.write = (chunk) => {
    res.chunks.push(String(chunk));
    return true;
  };
  res.end = (chunk) => {
    if (chunk !== undefined && chunk !== null) res.chunks.push(String(chunk));
    res.writableEnded = true;
    res.emit('finish');
    res.emit('close');
  };
  res.destroy = () => {
    res.destroyed = true;
    res.writableEnded = true;
    res.emit('close');
  };
  return res;
}

test('Radix KV - buildImmutableSystemPrompt es idéntico byte-a-byte al variar fecha, usuario, workspace y tools', () => {
  const p1 = buildImmutableSystemPrompt({
    activeModelId: 'relic-1.5b',
    engineUrl: 'http://127.0.0.1:8080',
    toolProfile: TOOL_PROFILE.AGENT_TOOLS,
    enabledToolsCount: 2,
    enabledToolNames: ['ping', 'ls'],
    allowedPaths: ['/workspaces/alice'],
    activeWorkspaceRoot: '/workspaces/alice',
    userRole: 'user',
  });
  const p2 = buildImmutableSystemPrompt({
    activeModelId: 'relic-1.5b',
    engineUrl: 'http://127.0.0.1:8080',
    toolProfile: TOOL_PROFILE.AGENT_TOOLS,
    enabledToolsCount: 5,
    enabledToolNames: ['read_file', 'write_file', 'run_code', 'find_path', 'ping'],
    allowedPaths: ['/workspaces/bob', '/opt/extra'],
    activeWorkspaceRoot: '/workspaces/bob',
    userRole: 'admin',
  });

  assert.equal(p1, p2);
  assert.doesNotMatch(p1, /Fecha:/);
  assert.doesNotMatch(p1, /alice|bob/i);
  assert.doesNotMatch(p1, /Native tool schemas are provided/i);
  assert.match(p1, /<tool_call>/);

  const g1 = buildEnvironmentGrounding({ engineUrl: 'http://127.0.0.1:8080', activeModelId: 'relic-1.5b', toolProfile: 'AGENT_TOOLS' });
  const g2 = buildEnvironmentGrounding({
    engineUrl: 'http://127.0.0.1:8080',
    activeModelId: 'relic-1.5b',
    toolProfile: 'AGENT_TOOLS',
    allowedPaths: ['/other'],
    userRole: 'admin',
    now: new Date('2030-01-01T00:00:00Z'),
  });
  assert.equal(g1, g2);

  const dyn = buildDynamicTurnContext({
    allowedPaths: ['/workspaces/alice'],
    activeWorkspaceRoot: '/workspaces/alice',
    toolNames: ['ping', 'ls'],
    toolProfile: 'AGENT_TOOLS',
    userRole: 'user',
    now: new Date('2026-05-10T12:00:00Z'),
  });
  assert.match(dyn, /Workspace activo: \/workspaces\/alice/);
  assert.match(dyn, /Herramientas activas \(2\): ping, ls/);
  assert.match(dyn, /Rol del usuario: user · Fecha: 2026-05-10/);
});

test('Radix KV - buildRequestContext no concatena system del cliente dentro de stableSystem', async () => {
  const ctxPlain = await buildRequestContext({
    prompt: 'Explícame recursividad',
    payload: { messages: [{ role: 'user', content: 'Explícame recursividad' }] },
    activeModelId: 'relic-1.5b',
    modelSettings: {},
    memoryStore: null,
    allTools: [],
    userRole: 'user',
  });
  const ctxWithClientSystem = await buildRequestContext({
    prompt: 'Explícame recursividad',
    payload: {
      messages: [
        { role: 'system', content: 'INSTRUCCION_CLIENTE_DINAMICA_123' },
        { role: 'user', content: 'Explícame recursividad' },
      ],
    },
    activeModelId: 'relic-1.5b',
    modelSettings: {},
    memoryStore: null,
    allTools: [],
    userRole: 'user',
  });

  assert.equal(ctxPlain.finalMessages[0].role, 'system');
  assert.equal(ctxWithClientSystem.finalMessages[0].role, 'system');
  assert.equal(ctxPlain.finalMessages[0].content, ctxWithClientSystem.finalMessages[0].content);
  assert.ok(!ctxWithClientSystem.finalMessages[0].content.includes('INSTRUCCION_CLIENTE_DINAMICA_123'));
  assert.ok(ctxWithClientSystem.finalMessages.some(
    (m) => m.role === 'user' && String(m.content).includes('INSTRUCCION_CLIENTE_DINAMICA_123')
  ));
});

test('resolveToolProfile - mantiene perfil estable durante una conversación activa', () => {
  const profileAfterTool = resolveToolProfile({
    prompt: 'Ahora explica qué pasó',
    messages: [
      { role: 'user', content: 'Lee el archivo package.json' },
      { role: 'assistant', content: 'Revisando...' },
      { role: 'user', content: 'Ahora explica qué pasó' },
    ],
  });
  assert.equal(profileAfterTool, TOOL_PROFILE.AGENT_TOOLS);

  const profilePureChat = resolveToolProfile({
    prompt: 'Qué es un árbol binario?',
    messages: [
      { role: 'user', content: 'Hola, explica recursividad' },
      { role: 'assistant', content: 'La recursividad...' },
      { role: 'user', content: 'Qué es un árbol binario?' },
    ],
  });
  assert.equal(profilePureChat, TOOL_PROFILE.CHAT_NO_TOOLS);
});

test('Router - reutiliza singleton de ChatOrchestratorService y conserva estado de CircuitBreaker', () => {
  const router = createRouter({
    sessionStore: { list: () => [], get: () => null },
    relicMemoryStore: { getAll: () => [] },
    mcpClient: { isInitialized: false, tools: [] },
    allTools: [],
    executeTool: async () => ({ isError: false, content: [] }),
  });

  const orch1 = router.chatOrchestrator;
  assert.ok(orch1);
  orch1.circuitConv.recordFailure();
  orch1.circuitConv.recordFailure();
  orch1.circuitConv.recordFailure();
  assert.equal(orch1.circuitConv.isOpen(), true);
  assert.equal(router.chatOrchestrator, orch1);
});

test('securityGuard - ignora x-user-id no autenticado y acota rateLimitMemory con LRU', async () => {
  resetSecurityGuardState();

  const keySpoofA = extractClientKey({ headers: { 'x-user-id': 'victim-a' }, socket: { remoteAddress: '10.0.0.5' } });
  const keySpoofB = extractClientKey({ headers: { 'x-user-id': 'victim-b' }, socket: { remoteAddress: '10.0.0.5' } });
  assert.equal(keySpoofA, 'ip:10.0.0.5');
  assert.equal(keySpoofB, 'ip:10.0.0.5');

  const keyAuthed = extractClientKey({
    headers: { 'x-user-id': 'spoofed' },
    gatewayUser: { userId: 'real-user-1' },
    socket: { remoteAddress: '10.0.0.5' },
  });
  assert.equal(keyAuthed, 'u:real-user-1');

  // Llenar más allá de 10_000 entradas y verificar tope duro
  for (let i = 0; i < 10_050; i++) {
    const req = { headers: {}, socket: { remoteAddress: `192.0.2.${i}` } };
    const res = createMockRes();
    await checkRateLimit(req, res, { keyPrefix: 'rl:cap', limit: 5, windowSec: 60 });
  }
  assert.ok(getRateLimitMemorySize() <= 10_000, `Esperado <= 10000, obtenido ${getRateLimitMemorySize()}`);

  // releaseStreamSlot nunca deja contador negativo
  await releaseStreamSlot('u:never-acquired');
  assert.equal(getActiveStreamsCount(), 0);
  const s = await acquireStreamSlot('u:slot-check', 2);
  assert.equal(s.allowed, true);
  await releaseStreamSlot('u:slot-check');
  await releaseStreamSlot('u:slot-check');
  assert.equal(getActiveStreamsCount(), 0);
});

test('httpBodyParser - preserva UTF-8 multibyte partido entre chunks', async () => {
  const full = Buffer.from(JSON.stringify({ saludo: '¡Hola mundo 🚀 café niño!' }), 'utf8');
  // Cortar deliberadamente dentro del emoji (4 bytes)
  const emojiIdx = full.indexOf(Buffer.from('🚀', 'utf8'));
  const chunk1 = full.subarray(0, emojiIdx + 2);
  const chunk2 = full.subarray(emojiIdx + 2);

  const req = new EventEmitter();
  req.destroy = () => {};
  const res = createMockRes();

  const parsedPromise = parseJsonBody(req, res);
  req.emit('data', chunk1);
  req.emit('data', chunk2);
  req.emit('end');

  const parsed = await parsedPromise;
  assert.deepEqual(parsed, { saludo: '¡Hola mundo 🚀 café niño!' });
  assert.equal(res.statusCode, 200);
});

test('SseEventEmitter - maneja backpressure con drain y limpia listeners sin duplicarlos', async () => {
  const res = createMockRes();
  let writeCalls = 0;
  let drainRequired = true;
  res.write = (chunk) => {
    writeCalls += 1;
    res.chunks.push(String(chunk));
    if (drainRequired) {
      drainRequired = false;
      return false;
    }
    return true;
  };

  const emitter1 = createSseEventEmitter(res, { flushMs: 5 });
  const emitter2 = createSseEventEmitter(res, { flushMs: 5 });
  assert.equal(emitter1, emitter2);
  assert.equal(res.listenerCount('close'), 1);
  assert.equal(res.listenerCount('finish'), 1);
  assert.equal(res.listenerCount('error'), 1);

  emitter1.delta('primero ');
  emitter1.flushText();
  assert.equal(writeCalls, 1);
  assert.equal(emitter1._draining, true);

  // Nuevo delta mientras hay backpressure queda en buffer hasta 'drain'
  emitter1.delta('segundo');
  emitter1.flushText();
  assert.equal(writeCalls, 1);

  res.emit('drain');
  assert.equal(emitter1._draining, false);
  assert.equal(writeCalls, 2);
  assert.ok(res.chunks.join('').includes('segundo'));

  emitter1.done();
  assert.equal(res.listenerCount('close'), 0);
  assert.equal(res.listenerCount('finish'), 0);
  assert.equal(res.listenerCount('error'), 0);
});

test('SseEventEmitter - corta stream cuando backpressure excede el límite configurado', () => {
  const res = createMockRes();
  res.write = () => false;
  const emitter = new SseEventEmitter(res, { flushMs: 50, maxBufferChars: 32, maxBackpressureBytes: 64 });
  emitter.delta('a'.repeat(16));
  emitter.flushText();
  assert.equal(emitter._draining, true);

  emitter.delta('b'.repeat(40));
  assert.equal(res.destroyed, true);
  assert.equal(emitter.closed, true);
});

test('RelicFileExplorerService - bloquea .env*, evita colisiones de userId, oculta symlinks externos y aplica cuota', async () => {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-fs-sec-'));
  try {
    const workspaces = path.join(tmpBase, 'workspaces');
    const outside = path.join(tmpBase, 'outside');
    await fs.mkdir(workspaces, { recursive: true });
    await fs.mkdir(outside, { recursive: true });
    await fs.writeFile(path.join(outside, 'secret.txt'), 'TOP_SECRET', 'utf8');

    const explorer = new RelicFileExplorerService({ workspacesRoot: workspaces, adminVpsRoots: [workspaces] });

    // Colisión evitada entre caracteres saneados
    const sbDot = await explorer.ensureUserSandbox('user.a');
    const sbUnder = await explorer.ensureUserSandbox('user_a');
    assert.notEqual(sbDot, sbUnder);

    const user = { id: 'user_clean', role: 'user' };
    const sb = await explorer.ensureUserSandbox(user.id);
    await fs.writeFile(path.join(sb, '.env'), 'KEY=123', 'utf8');
    let symlinkCreated = false;
    try {
      await fs.symlink(outside, path.join(sb, 'ext_link'), process.platform === 'win32' ? 'junction' : 'dir');
      symlinkCreated = true;
    } catch (err) {
      if (err?.code !== 'EPERM') throw err;
    }

    // Acceso directo a .env bloqueado
    await assert.rejects(
      () => explorer.browse({ user, requestedPath: path.join(sb, '.env') }),
      (err) => err.statusCode === 403 && err.code === 'ERR_PATH_FORBIDDEN'
    );

    // browse oculta .env y no expone symlink externo
    const listing = await explorer.browse({ user });
    assert.equal(listing.items.length, 0);
    if (symlinkCreated) {
      assert.ok(!listing.items.some((item) => item.name === 'ext_link'));
    }

    // Cuota por archivo > 5 MiB
    await assert.rejects(
      () => explorer.checkWorkspaceQuota(user, MAX_UPLOAD_FILE_BYTES + 1),
      (err) => err.statusCode === 413 && err.code === 'ERR_QUOTA_FILE_TOO_LARGE'
    );
  } finally {
    await fs.rm(tmpBase, { recursive: true, force: true });
  }
});

import { classifyShellCommand } from '../tools/shellExecutor.mjs';
import { TokenUsageTracker } from '../services/tokenUsageTracker.mjs';

test('SessionModel - fail-closed por ownerId y cota máxima en memoria', async (t) => {
  let SessionModel;
  try {
    ({ SessionModel } = await import('../models/SessionModel.mjs'));
  } catch (err) {
    if (err?.code === 'ERR_MODULE_NOT_FOUND' && /'pg'/.test(err.message)) {
      t.skip('Dependencia pg no disponible en este entorno');
      return;
    }
    throw err;
  }
  const tmpFile = path.join(os.tmpdir(), `relic-sess-cap-${Date.now()}.json`);
  const model = new SessionModel(tmpFile, '', { databaseUrl: '', maxSessions: 3 });
  try {
    const owned = model.create({ id: 's1', title: 'Alice', ownerId: 'usr_alice' });
    assert.equal(model.get(owned.id, null), null);
    assert.equal(model.get(owned.id, ''), null);
    assert.equal(model.get(owned.id, 'usr_alice')?.id, 's1');

    const unowned = model.create({ id: 's0', title: 'Orphan' });
    assert.equal(model.get(unowned.id, 'usr_admin_001'), null);
    assert.equal(model.get(unowned.id, 'default'), null);

    // Superar cota máxima de 3 sesiones
    model.create({ id: 's2', title: 'Dos', ownerId: 'usr_alice' });
    model.create({ id: 's3', title: 'Tres', ownerId: 'usr_alice' });
    model.create({ id: 's4', title: 'Cuatro', ownerId: 'usr_alice' });
    assert.ok(model.sessions.size <= 3);
  } finally {
    model.close();
    await fs.rm(tmpFile, { force: true }).catch(() => {});
  }
});

test('ToolLoopRunner - semáforo acotado devuelve 503 con Retry-After cuando se satura', async () => {
  const runner = new ToolLoopRunner({
    circuitConv: new CircuitBreaker('test-sat'),
    intentRouter: {
      executeAutonomousFallback: async () => {},
      sessionNeedsLlmTitle: () => false,
      saveHistory: () => {},
      maybeAssignLlmTitle: async () => {},
    },
    conversationalEngineUrl: 'http://127.0.0.1:19999/v1/chat/completions',
    maxEngineConcurrency: 1,
    maxEngineQueue: 0,
    queueTimeoutMs: 500,
    fetchClient: async () => new Promise(() => {}),
  });

  // Ocupar el único slot del semáforo
  const release = await runner.engineSemaphore.acquire();
  try {
    const res = createMockRes();
    await runner.run({
      req: { headers: {} },
      res,
      prompt: 'Hola',
      sessionId: 'sess-sat',
      payload: { messages: [{ role: 'user', content: 'Hola' }] },
      userRole: 'user',
    });
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['retry-after'], '5');
  } finally {
    release();
  }
});

test('shellExecutor, tokenUsageTracker, gatewayHeartbeat, ModelJobManager y jsonView - controles de producción', async (t) => {
  // shellExecutor excluye rutas sensibles
  assert.equal(classifyShellCommand('cat .env').tier, 3);
  assert.equal(classifyShellCommand('cat /etc/passwd').tier, 3);
  assert.equal(classifyShellCommand('curl http://169.254.169.254/latest/meta-data/').tier, 3);

  // tokenUsageTracker acota usuarios/modelos y prioriza CONTROL_PLANE_INTERNAL_SECRET
  const prevInternal = process.env.CONTROL_PLANE_INTERNAL_SECRET;
  const prevSecret = process.env.CONTROL_PLANE_SECRET;
  process.env.CONTROL_PLANE_INTERNAL_SECRET = 'internal-priority-secret';
  process.env.CONTROL_PLANE_SECRET = 'legacy-secret';
  const prevFetch = globalThis.fetch;
  const seenHeaders = [];
  globalThis.fetch = async (url, opts) => {
    seenHeaders.push({ url, headers: opts?.headers || {} });
    return { ok: true, status: 200 };
  };
  t.after(() => {
    globalThis.fetch = prevFetch;
    if (prevInternal === undefined) delete process.env.CONTROL_PLANE_INTERNAL_SECRET;
    else process.env.CONTROL_PLANE_INTERNAL_SECRET = prevInternal;
    if (prevSecret === undefined) delete process.env.CONTROL_PLANE_SECRET;
    else process.env.CONTROL_PLANE_SECRET = prevSecret;
  });

  const tracker = new TokenUsageTracker();
  tracker.recordInference({ modelId: 'm1', promptTokens: 10, completionTokens: 5, durationMs: 100, userId: 'u1' });
  assert.equal(seenHeaders[0].headers['X-Internal-Secret'], 'internal-priority-secret');

  for (let i = 0; i < 520; i++) {
    tracker.recordInference({ modelId: `model_${i}`, promptTokens: 1, completionTokens: 1, durationMs: 10 });
  }
  assert.ok(Object.keys(tracker.getSnapshot().usageByModel).length <= 500);

  // gatewayHeartbeat prioriza CONTROL_PLANE_INTERNAL_SECRET y expone stop()
  const hbHeaders = [];
  const hb = createGatewayHeartbeat({
    controlPlaneUrl: 'http://127.0.0.1:4100',
    engineUrl: 'http://127.0.0.1:8080',
    intervalMs: 60_000,
    fetchClient: async (url, opts) => {
      if (String(url).includes('/api/servers/heartbeat')) hbHeaders.push(opts.headers);
      return { ok: false, json: async () => ({}) };
    },
  });
  await hb.sendHeartbeat();
  hb.stop();
  assert.equal(hbHeaders[0]['X-Internal-Secret'], 'internal-priority-secret');
  assert.equal(hbHeaders[0]['x-service-token'], 'internal-priority-secret');

  // ModelJobManager purga jobs finalizados antiguos
  const jm = new ModelJobManager({ jobTtlMs: 10, maxJobs: 2 });
  const j1 = jm.createJob('download', { stagingId: 'a' });
  jm.notify(j1, { status: 'completed' });
  j1.updatedAt = new Date(Date.now() - 1000).toISOString();
  const j2 = jm.createJob('download', { stagingId: 'b' });
  jm.notify(j2, { status: 'failed' });
  const j3 = jm.createJob('download', { stagingId: 'c' });
  jm.notify(j3, { status: 'completed' });
  assert.equal(jm.get(j1.id), null);
  assert.ok(jm.jobs.size <= 2);

  // jsonView incluye X-Relic-Gateway-Key y no emite * sin Origin cuando ALLOWED_ORIGINS está configurado
  const prevOrigins = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://app.example.com';
  t.after(() => {
    if (prevOrigins === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = prevOrigins;
  });
  const resCors = createMockRes();
  setCorsHeaders(resCors, { headers: {} });
  assert.equal(resCors.headers['access-control-allow-origin'], undefined);
  assert.match(resCors.headers['access-control-allow-headers'], /X-Relic-Gateway-Key/i);
});
