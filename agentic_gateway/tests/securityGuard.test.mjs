import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import {
  checkRateLimit,
  acquireStreamSlot,
  releaseStreamSlot,
  getActiveStreamsCount,
  resetSecurityGuardState,
  startGatewayHeartbeat,
} from '../middleware/securityGuard.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { setCorsHeaders } from '../views/jsonView.mjs';
import { MAX_BODY_BYTES, MAX_CONCURRENT_STREAMS_PER_USER } from '../config.mjs';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    writeHead(code, hdrs) {
      this.statusCode = code;
      if (hdrs) Object.entries(hdrs).forEach(([k, v]) => { this.headers[k.toLowerCase()] = v; });
    },
    end(chunk) { this.body = chunk ? String(chunk) : ''; },
  };
}

test('securityGuard - checkRateLimit bloquea con 429 y Retry-After al superar el límite', async () => {
  resetSecurityGuardState();
  const req = { headers: { 'x-user-id': 'user-rl-1' } };

  for (let i = 0; i < 3; i++) {
    const res = createMockRes();
    const ok = await checkRateLimit(req, res, { keyPrefix: 'rl:test', limit: 3, windowSec: 60 });
    assert.equal(ok, true);
    assert.equal(res.statusCode, 200);
  }

  const resBlocked = createMockRes();
  const okBlocked = await checkRateLimit(req, resBlocked, { keyPrefix: 'rl:test', limit: 3, windowSec: 60 });
  assert.equal(okBlocked, false);
  assert.equal(resBlocked.statusCode, 429);
  assert.ok(Number(resBlocked.headers['retry-after']) >= 1);
});

test('securityGuard - acquireStreamSlot y releaseStreamSlot limitan streams concurrentes por usuario', async () => {
  resetSecurityGuardState();
  assert.equal(MAX_CONCURRENT_STREAMS_PER_USER, 3);

  const s1 = await acquireStreamSlot('u:stream1');
  const s2 = await acquireStreamSlot('u:stream1');
  const s3 = await acquireStreamSlot('u:stream1');
  const s4 = await acquireStreamSlot('u:stream1');

  assert.equal(s1.allowed, true);
  assert.equal(s2.allowed, true);
  assert.equal(s3.allowed, true);
  assert.equal(s4.allowed, false);
  assert.equal(getActiveStreamsCount(), 3);

  await releaseStreamSlot('u:stream1');
  assert.equal(getActiveStreamsCount(), 2);

  const s5 = await acquireStreamSlot('u:stream1');
  assert.equal(s5.allowed, true);
  assert.equal(getActiveStreamsCount(), 3);
});

test('securityGuard - startGatewayHeartbeat envía POST /api/servers/heartbeat con telemetría', async () => {
  resetSecurityGuardState();
  const calls = [];
  const mockFetch = async (url, opts) => {
    calls.push({ url, opts });
    if (url === 'http://127.0.0.1:8080/health') {
      return {
        ok: true,
        json: async () => ({
          active_model: 'relic-1b',
          vram_mb: 1536,
          queue_depth: 1,
          slots_busy: 1,
          slots_total: 2,
          decode_tok_s: 19.2,
        }),
      };
    }
    return { ok: true };
  };

  const hb = startGatewayHeartbeat({
    controlPlaneUrl: 'http://127.0.0.1:4100',
    secret: 'sec-123',
    engineUrl: 'http://127.0.0.1:8080',
    mcpClient: { isInitialized: true, tools: [{ name: 't1' }, { name: 't2' }] },
    intervalMs: 60_000,
    fetchClient: mockFetch,
  });

  await hb.sendHeartbeat();
  hb.stop();

  const hbCalls = calls.filter((c) => c.url === 'http://127.0.0.1:4100/api/servers/heartbeat');
  assert.equal(hbCalls.length, 2);

  const gwCall = hbCalls.find((c) => JSON.parse(c.opts.body).nodeId === 'agentic_gateway');
  assert.ok(gwCall);
  assert.equal(gwCall.opts.method, 'POST');
  assert.equal(gwCall.opts.headers['x-service-token'], 'sec-123');
  const payload = JSON.parse(gwCall.opts.body);
  assert.equal(payload.nodeId, 'agentic_gateway');
  assert.equal(payload.role, 'gateway');
  assert.equal(typeof payload.rssMb, 'number');
  assert.equal(typeof payload.heapMb, 'number');
  assert.equal(typeof payload.cpuPercent, 'number');
  assert.equal(payload.mcpToolsCount, 2);
  assert.equal(payload.engineOnline, true);
  assert.equal(payload.vramMb, 1536);
  assert.equal(payload.queueDepth, 1);
  assert.equal(payload.slotsBusy, 1);
  assert.equal(payload.slotsTotal, 2);
  assert.equal(payload.tokPerSec, 19.2);

  const engCall = hbCalls.find((c) => JSON.parse(c.opts.body).nodeId === 'relic_engine_local');
  assert.ok(engCall);
  assert.equal(engCall.opts.method, 'POST');
  assert.equal(engCall.opts.headers['x-service-token'], 'sec-123');
  const engPayload = JSON.parse(engCall.opts.body);
  assert.equal(engPayload.name, 'RELIC Engine Local');
  assert.equal(engPayload.role, 'engine');
  assert.equal(engPayload.baseUrl, 'http://127.0.0.1:8080');
  assert.equal(engPayload.region, 'local');
  assert.equal(engPayload.maxConcurrency, 4);
  assert.equal(engPayload.engineOnline, true);
  assert.equal(engPayload.activeModel, 'relic-1b');
  assert.equal(engPayload.vramMb, 1536);
  assert.equal(engPayload.queueDepth, 1);
  assert.equal(engPayload.slotsBusy, 1);
  assert.equal(engPayload.slotsTotal, 2);
  assert.equal(engPayload.tokPerSec, 19.2);
  assert.equal(typeof engPayload.latencyMs, 'number');
});

test('securityGuard - startGatewayHeartbeat omite relic_engine_local si el motor es inaccesible', async () => {
  resetSecurityGuardState();
  const calls = [];
  const mockFetch = async (url, opts) => {
    calls.push({ url, opts });
    if (url === 'http://127.0.0.1:8080/health') {
      throw new Error('ECONNREFUSED');
    }
    return { ok: true };
  };

  const hb = startGatewayHeartbeat({
    controlPlaneUrl: 'http://127.0.0.1:4100',
    secret: 'sec-123',
    engineUrl: 'http://127.0.0.1:8080',
    intervalMs: 60_000,
    fetchClient: mockFetch,
  });

  await hb.sendHeartbeat();
  hb.stop();

  const hbCalls = calls.filter((c) => c.url === 'http://127.0.0.1:4100/api/servers/heartbeat');
  assert.equal(hbCalls.length, 1);
  const gwPayload = JSON.parse(hbCalls[0].opts.body);
  assert.equal(gwPayload.nodeId, 'agentic_gateway');
  assert.equal(gwPayload.engineOnline, false);
  assert.equal(gwPayload.mcpToolsCount, 0);
  assert.equal(typeof gwPayload.cpuPercent, 'number');
});

test('httpBodyParser - usa MAX_BODY_BYTES (1MB) por defecto y aplica timeout de lectura', async () => {
  assert.equal(MAX_BODY_BYTES, 1048576);

  // Timeout de lectura (simulado con 20ms)
  const slowReq = new Readable({ read() {} });
  let destroyed = false;
  slowReq.destroy = () => { destroyed = true; };
  const resTimeout = createMockRes();

  const parsed = await parseJsonBody(slowReq, resTimeout, 1024, undefined, 20);
  assert.equal(parsed, null);
  assert.equal(resTimeout.statusCode, 408);
  assert.equal(destroyed, true);
});

test('jsonView - setCorsHeaders respeta ALLOWED_ORIGINS cuando está configurado', (t) => {
  const prev = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://app.relic.local,https://admin.relic.local';
  t.after(() => {
    if (prev === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = prev;
  });

  const resAllowed = createMockRes();
  setCorsHeaders(resAllowed, { headers: { origin: 'https://app.relic.local' } });
  assert.equal(resAllowed.headers['access-control-allow-origin'], 'https://app.relic.local');

  const resDenied = createMockRes();
  setCorsHeaders(resDenied, { headers: { origin: 'https://evil.example.com' } });
  assert.equal(resDenied.headers['access-control-allow-origin'], undefined);
});
