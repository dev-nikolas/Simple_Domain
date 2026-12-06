import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { ToolLoopRunner } from '../services/chat/ToolLoopRunner.mjs';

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

function makeSseStreamResponse(tokens, { telemetry } = {}) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const tok of tokens) {
        const payload = { choices: [{ delta: { content: tok } }] };
        if (telemetry) payload.relic_telemetry = telemetry;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      }
      if (telemetry) {
        // Emit a final telemetry-only chunk (some engines attach telemetry at end)
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: {} }], relic_telemetry: telemetry })}\n\n`));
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

function makeDeps(overrides = {}) {
  return {
    memoryStore: null,
    mcpClient: null,
    allTools: null,
    runtimeTargetManager: null,
    harnessPackLoader: null,
    circuitConv: { isOpen: () => false, recordSuccess: () => {}, recordFailure: () => {} },
    intentRouter: {
      sessionNeedsLlmTitle: () => false,
      saveHistory: () => {},
      maybeAssignLlmTitle: async () => {},
      executeAutonomousFallback: async () => {},
    },
    conversationalEngineUrl: 'http://local.test/v1/chat/completions',
    relicCoreUrl: 'http://local.test/v1/chat/completions',
    ...overrides,
  };
}

async function waitFor(predicate, { timeoutMs = 1000, intervalMs = 20 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await predicate();
    if (ok) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

test('ToolLoopRunner persiste telemetría por paso en NDJSON con campos requeridos', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'toolloop-telemetry-'));
  const telemetryPath = path.join(tmpDir, 'toolloop_telemetry.ndjson');

  try {
    const telemetry = {
      ttft_ms: 42,
      prefill_tokens_reused: 128,
      prefill_tokens_computed: 64,
      decode_tok_s: 25.5,
      decode_tokens: 10,
    };

    const fetchClient = async () => makeSseStreamResponse(['Hola ', 'mundo'], { telemetry });
    const runner = new ToolLoopRunner({
      ...makeDeps(),
      fetchClient,
      telemetryPath,
    });

    const res = createMockResponse();
    await runner.run({
      req: {},
      res,
      prompt: 'hola',
      sessionId: 'sess_test_1',
      payload: { messages: [{ role: 'user', content: 'hola' }] },
      activeModelId: 'model-test',
      modelSettings: {},
    });

    const out = res.output();
    assert.ok(out.includes('event: done'), 'debe emitir done');
    assert.ok(out.includes('Hola mundo'), 'debe emitir texto de respuesta');

    const written = await waitFor(async () => {
      try {
        const s = await fs.stat(telemetryPath);
        return s.size > 0;
      } catch (err) {
        if (err && err.code === 'ENOENT') return false;
        throw err;
      }
    });
    assert.ok(written, 'debe escribir el archivo de telemetría');

    const raw = await fs.readFile(telemetryPath, 'utf8');
    const lines = raw.trim().split('\n').filter(Boolean);
    assert.equal(lines.length, 1, 'debe registrar una línea por paso');

    const rec = JSON.parse(lines[0]);
    const requiredKeys = [
      'ts',
      'session_id',
      'step',
      'model',
      'infer_ms',
      'ttft_ms',
      'prefill_tokens_reused',
      'prefill_tokens_computed',
      'decode_tok_s',
      'decode_tokens',
      'decode_ms_est',
      'prefill_ms_est',
    ];
    for (const k of requiredKeys) {
      assert.ok(Object.prototype.hasOwnProperty.call(rec, k), `falta campo requerido: ${k}`);
    }

    assert.equal(rec.session_id, 'sess_test_1');
    assert.equal(rec.step, 0);
    assert.equal(rec.model, 'model-test');
    assert.equal(typeof rec.ts, 'string');
    assert.ok(!Number.isNaN(Date.parse(rec.ts)), 'ts debe ser ISO parseable');
    assert.equal(typeof rec.infer_ms, 'number');
    assert.ok(rec.infer_ms >= 0);
    assert.equal(rec.ttft_ms, 42);
    assert.equal(rec.prefill_tokens_reused, 128);
    assert.equal(rec.prefill_tokens_computed, 64);
    assert.equal(rec.decode_tok_s, 25.5);
    assert.equal(rec.decode_tokens, 10);
    assert.equal(rec.decode_ms_est, Math.round((10 / 25.5) * 1000));
    assert.equal(rec.prefill_ms_est, 42);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('ToolLoopRunner no rompe el flujo si falla la persistencia de telemetría (append falla)', async () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => { warnings.push(args.map(String).join(' ')); };

  try {
    const telemetry = { ttft_ms: 10, decode_tok_s: 5, decode_tokens: 2 };
    const fetchClient = async () => makeSseStreamResponse(['ok'], { telemetry });

    const runner = new ToolLoopRunner({
      ...makeDeps(),
      fetchClient,
      telemetryPath: path.join(os.tmpdir(), 'toolloop-telemetry-nope.ndjson'),
      telemetryAppend: async () => {
        throw new Error('disk full (simulated)');
      },
    });

    const res = createMockResponse();
    await assert.doesNotReject(async () => {
      await runner.run({
        req: {},
        res,
        prompt: 'ping',
        sessionId: 'sess_test_fail',
        payload: { messages: [{ role: 'user', content: 'ping' }] },
        activeModelId: 'model-test',
        modelSettings: {},
      });
    });

    const out = res.output();
    assert.ok(out.includes('event: done'), 'debe completar el flujo con done aunque falle el disco');
    assert.ok(out.includes('ok'), 'debe conservar la respuesta al usuario');

    // Dar tiempo al catch fire-and-forget
    const warned = await waitFor(async () => warnings.some((w) => w.includes('[ToolLoop][telemetry] persist failed')), { timeoutMs: 1000, intervalMs: 10 });
    assert.ok(warned, 'debe registrar warning de persistencia fallida');
  } finally {
    console.warn = originalWarn;
  }
});
