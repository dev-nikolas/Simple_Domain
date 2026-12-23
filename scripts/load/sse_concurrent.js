/**
 * k6 — Concurrent SSE streams & abrupt disconnect slot/FD release test.
 *
 * Environment variables (do NOT hardcode real secrets):
 *   GATEWAY_URL       Base URL of agentic_gateway (default: http://127.0.0.1:3001)
 *   AUTH_TOKEN        Bearer token for authenticated requests (required unless GATEWAY_URL is unauthenticated dev)
 *   CHAT_MODEL        Optional model id sent in /v1/chat/completions
 *   TARGET_VUS        Peak concurrency tier: 50, 200, or 1000 (default: 50)
 *   RAMP_DURATION     Ramp-up duration to TARGET_VUS (default: 20s)
 *   HOLD_DURATION     Steady hold duration at TARGET_VUS (default: 45s)
 *   ABRUPT_TIMEOUT    Client abort timeout for abrupt disconnects (default: 1500ms)
 *   ABRUPT_RATIO      Fraction of TARGET_VUS performing abrupt disconnects, 0.1-0.6 (default: 0.3)
 *   STEADY_TIMEOUT    Timeout for normal SSE streams (default: 20s)
 *   PROMPT_TEXT       Prompt sent to chat completions (default: "Responde solo OK")
 *   MAX_TOKENS        Max completion tokens per stream (default: 32)
 *
 * Example:
 *   k6 run -e GATEWAY_URL=http://127.0.0.1:3001 -e AUTH_TOKEN="$TOKEN" \
 *     -e TARGET_VUS=200 -e ABRUPT_TIMEOUT=1200ms scripts/load/sse_concurrent.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const GATEWAY_URL = (__ENV.GATEWAY_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
const AUTH_TOKEN = (__ENV.AUTH_TOKEN || '').replace(/^Bearer\s+/i, '');
const CHAT_MODEL = __ENV.CHAT_MODEL || '';
const TARGET_VUS = Math.max(1, Number(__ENV.TARGET_VUS || 50));
const RAMP_DURATION = __ENV.RAMP_DURATION || '20s';
const HOLD_DURATION = __ENV.HOLD_DURATION || '45s';
const ABRUPT_TIMEOUT = __ENV.ABRUPT_TIMEOUT || '1500ms';
const ABRUPT_RATIO = Math.min(0.6, Math.max(0.1, Number(__ENV.ABRUPT_RATIO || 0.3)));
const STEADY_TIMEOUT = __ENV.STEADY_TIMEOUT || '20s';
const PROMPT_TEXT = __ENV.PROMPT_TEXT || 'Responde solo OK';
const MAX_TOKENS = Math.max(8, Number(__ENV.MAX_TOKENS || 32));

const abruptVUs = Math.max(1, Math.round(TARGET_VUS * ABRUPT_RATIO));
const steadyVUs = Math.max(1, TARGET_VUS - abruptVUs);

const http5xxRate = new Rate('http_5xx_rate');
const sseSlotLeakRate = new Rate('sse_slot_leak_rate');
const backpressure429Count = new Counter('sse_backpressure_429_count');
const abruptAbortCount = new Counter('sse_abrupt_abort_count');
const sseDurationMs = new Trend('sse_stream_duration_ms', true);

const expectedSteady = http.expectedStatuses(200, 429);
const expectedAbrupt = http.expectedStatuses(0, 200, 429);

function durationBudgetMs(targetVUs) {
  if (targetVUs >= 1000) return { p95: 15000, p99: 25000 };
  if (targetVUs >= 200) return { p95: 8000, p99: 15000 };
  return { p95: 5000, p99: 10000 };
}

const budget = durationBudgetMs(TARGET_VUS);

export const options = {
  scenarios: {
    sse_steady: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: RAMP_DURATION, target: steadyVUs },
        { duration: HOLD_DURATION, target: steadyVUs },
        { duration: '10s', target: 0 },
      ],
      tags: { stage: `vus_${TARGET_VUS}`, mode: 'steady' },
      exec: 'runSteadyStream',
    },
    sse_abrupt_disconnect: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: RAMP_DURATION, target: abruptVUs },
        { duration: HOLD_DURATION, target: abruptVUs },
        { duration: '10s', target: 0 },
      ],
      tags: { stage: `vus_${TARGET_VUS}`, mode: 'abrupt' },
      exec: 'runAbruptDisconnect',
    },
    sse_recovery_probe: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: 3,
      startTime: '90s',
      maxDuration: '30s',
      tags: { stage: 'recovery', mode: 'probe' },
      exec: 'runRecoveryProbe',
    },
  },
  thresholds: {
    http_5xx_rate: ['rate==0'],
    sse_slot_leak_rate: ['rate==0'],
    'http_req_duration{mode:steady}': [`p(95)<${budget.p95}`, `p(99)<${budget.p99}`],
    'http_req_duration{mode:probe}': ['p(95)<5000', 'p(99)<10000'],
  },
};

function buildHeaders() {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (AUTH_TOKEN) {
    headers.Authorization = `Bearer ${AUTH_TOKEN}`;
  }
  return headers;
}

function buildPayload() {
  const body = {
    stream: true,
    max_tokens: MAX_TOKENS,
    messages: [{ role: 'user', content: PROMPT_TEXT }],
  };
  if (CHAT_MODEL) {
    body.model = CHAT_MODEL;
  }
  return JSON.stringify(body);
}

function record5xx(res) {
  http5xxRate.add(res.status >= 500 && res.status < 600);
}

export function runSteadyStream() {
  const res = http.post(`${GATEWAY_URL}/v1/chat/completions`, buildPayload(), {
    headers: buildHeaders(),
    responseCallback: expectedSteady,
    timeout: STEADY_TIMEOUT,
  });
  record5xx(res);
  sseDurationMs.add(res.timings.duration);

  if (res.status === 429) {
    backpressure429Count.add(1);
    check(res, {
      'steady 429 includes Retry-After header': (r) => Boolean(r.headers['Retry-After'] || r.headers['retry-after']),
    });
  } else {
    const ct = String(res.headers['Content-Type'] || res.headers['content-type'] || '');
    check(res, {
      'steady stream returns 200': (r) => r.status === 200,
      'steady stream content-type is SSE': () => ct.includes('text/event-stream'),
    });
  }
  sleep(0.2);
}

export function runAbruptDisconnect() {
  const res = http.post(`${GATEWAY_URL}/v1/chat/completions`, buildPayload(), {
    headers: buildHeaders(),
    responseCallback: expectedAbrupt,
    timeout: ABRUPT_TIMEOUT,
  });
  // status 0 represents client-side timeout/abort, expected for abrupt disconnect testing.
  if (res.status === 0) {
    abruptAbortCount.add(1);
    http5xxRate.add(false);
    return;
  }
  record5xx(res);
  if (res.status === 429) {
    backpressure429Count.add(1);
  }
  sleep(0.05);
}

export function runRecoveryProbe() {
  const health = http.get(`${GATEWAY_URL}/health`, { timeout: '5s' });
  record5xx(health);
  const healthOk = check(health, {
    'recovery /health returns 200': (r) => r.status === 200,
  });

  const res = http.post(`${GATEWAY_URL}/v1/chat/completions`, buildPayload(), {
    headers: buildHeaders(),
    responseCallback: expectedSteady,
    timeout: STEADY_TIMEOUT,
  });
  record5xx(res);

  const slotFreed = healthOk && res.status !== 429 && res.status < 500;
  sseSlotLeakRate.add(!slotFreed);
  check(res, {
    'recovery chat is not stuck on 429 after abrupt disconnects': (r) => r.status !== 429,
    'recovery chat does not return 5xx': (r) => r.status < 500,
  });
  sleep(1.0);
}
