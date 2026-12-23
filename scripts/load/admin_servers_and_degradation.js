/**
 * k6 — Admin servers polling & WebSocket stream under inference engine degradation (429/503).
 *
 * Environment variables (do NOT hardcode real secrets):
 *   CONTROL_PLANE_URL  Base URL of control_plane (default: http://127.0.0.1:4100)
 *   GATEWAY_URL        Base URL of agentic_gateway (default: http://127.0.0.1:3001)
 *   ADMIN_TOKEN        Optional pre-issued admin bearer token
 *   ADMIN_EMAIL        Admin email when ADMIN_TOKEN is not provided
 *   ADMIN_PASSWORD     Admin password when ADMIN_TOKEN is not provided
 *   POLL_VUS           VUs polling GET /api/admin/servers (default: 10)
 *   WS_VUS             Concurrent WebSocket clients on /ws/servers (default: 5)
 *   DEGRADE_VUS        VUs probing gateway degradation behavior (default: 10)
 *   DURATION           Test duration per scenario (default: 1m)
 *   WS_HOLD_MS         Time each WS connection stays open per iteration (default: 5000)
 *   CHAT_MODEL         Optional model id for degradation probes
 *
 * Example:
 *   k6 run \
 *     -e CONTROL_PLANE_URL=http://127.0.0.1:4100 \
 *     -e GATEWAY_URL=http://127.0.0.1:3001 \
 *     -e ADMIN_EMAIL=admin@example.com \
 *     -e ADMIN_PASSWORD="$ADMIN_PASSWORD" \
 *     scripts/load/admin_servers_and_degradation.js
 */

import http from 'k6/http';
import ws from 'k6/ws';
import { check, fail, sleep } from 'k6';
import { Counter, Rate } from 'k6/metrics';

const CONTROL_PLANE_URL = (__ENV.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
const GATEWAY_URL = (__ENV.GATEWAY_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
const ADMIN_TOKEN_ENV = __ENV.ADMIN_TOKEN || '';
const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || '';
const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || '';
const POLL_VUS = Math.max(1, Number(__ENV.POLL_VUS || 10));
const WS_VUS = Math.max(1, Number(__ENV.WS_VUS || 5));
const DEGRADE_VUS = Math.max(1, Number(__ENV.DEGRADE_VUS || 10));
const DURATION = __ENV.DURATION || '1m';
const WS_HOLD_MS = Math.max(1000, Number(__ENV.WS_HOLD_MS || 5000));
const CHAT_MODEL = __ENV.CHAT_MODEL || '';

const controlPlane5xxRate = new Rate('control_plane_5xx_rate');
const gatewayHealth5xxRate = new Rate('gateway_health_5xx_rate');
const unexpected500Rate = new Rate('unexpected_500_rate');
const wsConnectSuccessRate = new Rate('ws_connect_success_rate');
const degradedResponses = new Counter('degraded_429_503_count');

const degradeExpected = http.expectedStatuses(200, 429, 503);

export const options = {
  scenarios: {
    admin_servers_polling: {
      executor: 'constant-vus',
      vus: POLL_VUS,
      duration: DURATION,
      tags: { stage: 'admin_poll' },
      exec: 'pollAdminServers',
    },
    ws_servers_stream: {
      executor: 'constant-vus',
      vus: WS_VUS,
      duration: DURATION,
      tags: { stage: 'ws_servers' },
      exec: 'streamWsServers',
    },
    engine_degradation_probe: {
      executor: 'constant-vus',
      vus: DEGRADE_VUS,
      duration: DURATION,
      tags: { stage: 'degradation' },
      exec: 'probeEngineDegradation',
    },
  },
  thresholds: {
    control_plane_5xx_rate: ['rate==0'],
    gateway_health_5xx_rate: ['rate==0'],
    unexpected_500_rate: ['rate==0'],
    ws_connect_success_rate: ['rate>0.99'],
    'http_req_duration{stage:admin_poll}': ['p(95)<300', 'p(99)<750'],
    'http_req_duration{stage:ws_servers}': ['p(95)<400', 'p(99)<900'],
    'http_req_duration{stage:degradation}': ['p(95)<5000', 'p(99)<12000'],
  },
};

function toWsBase(httpUrl) {
  if (httpUrl.startsWith('https://')) return `wss://${httpUrl.slice('https://'.length)}`;
  if (httpUrl.startsWith('http://')) return `ws://${httpUrl.slice('http://'.length)}`;
  return `ws://${httpUrl}`;
}

export function setup() {
  if (ADMIN_TOKEN_ENV) {
    return { token: ADMIN_TOKEN_ENV.replace(/^Bearer\s+/i, '') };
  }
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    fail('Set ADMIN_TOKEN or both ADMIN_EMAIL and ADMIN_PASSWORD.');
  }
  const res = http.post(
    `${CONTROL_PLANE_URL}/api/auth/login`,
    JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, timeout: '10s' }
  );
  controlPlane5xxRate.add(res.status >= 500 && res.status < 600);
  if (res.status !== 200) {
    fail(`Admin login failed with HTTP ${res.status}`);
  }
  const body = res.json();
  const token = body && (body.token || body.accessToken || body.access_token);
  if (!token) {
    fail('Admin login response did not contain a bearer token.');
  }
  return { token: String(token) };
}

export function pollAdminServers(data) {
  const res = http.get(`${CONTROL_PLANE_URL}/api/admin/servers`, {
    headers: { Authorization: `Bearer ${data.token}`, Accept: 'application/json' },
    timeout: '5s',
  });
  controlPlane5xxRate.add(res.status >= 500 && res.status < 600);
  check(res, {
    'GET /api/admin/servers returns 200': (r) => r.status === 200,
    'GET /api/admin/servers returns JSON': (r) => String(r.headers['Content-Type'] || '').includes('application/json'),
  });
  sleep(1.0);
}

export function streamWsServers(data) {
  const ticketRes = http.post(
    `${CONTROL_PLANE_URL}/api/auth/ws-ticket`,
    null,
    {
      headers: { Authorization: `Bearer ${data.token}`, Accept: 'application/json' },
      timeout: '5s',
    }
  );
  controlPlane5xxRate.add(ticketRes.status >= 500 && ticketRes.status < 600);

  let ticket = '';
  try {
    const payload = ticketRes.json();
    ticket = payload && payload.ticket ? String(payload.ticket) : '';
  } catch {
    ticket = '';
  }

  const hasTicket = check(ticketRes, {
    'POST /api/auth/ws-ticket returns 200': (r) => r.status === 200,
    'ws-ticket payload includes ticket': () => ticket.length > 0,
  });
  if (!hasTicket) {
    wsConnectSuccessRate.add(false);
    sleep(1.0);
    return;
  }

  const wsUrl = `${toWsBase(CONTROL_PLANE_URL)}/ws/servers?ticket=${encodeURIComponent(ticket)}`;
  let upgraded = false;
  let receivedMessage = false;

  const wsRes = ws.connect(wsUrl, {}, (socket) => {
    socket.on('open', () => {
      upgraded = true;
    });
    socket.on('message', () => {
      receivedMessage = true;
    });
    socket.on('error', (err) => {
      console.warn(`[ws_servers] socket error: ${err.error()}`);
    });
    socket.setTimeout(() => {
      socket.close();
    }, WS_HOLD_MS);
  });

  const ok = Boolean(wsRes && wsRes.status === 101 && upgraded);
  wsConnectSuccessRate.add(ok);
  check(wsRes, {
    'WS /ws/servers upgraded (101)': () => ok,
    'WS /ws/servers received snapshot or held cleanly': () => ok && (receivedMessage || wsRes.status === 101),
  });
  sleep(0.5);
}

export function probeEngineDegradation(data) {
  const healthRes = http.get(`${GATEWAY_URL}/health`, { timeout: '5s' });
  gatewayHealth5xxRate.add(healthRes.status >= 500 && healthRes.status < 600);
  check(healthRes, {
    'gateway /health stays 200 during degradation': (r) => r.status === 200,
  });

  const body = {
    stream: true,
    max_tokens: 16,
    messages: [{ role: 'user', content: 'Responde OK' }],
  };
  if (CHAT_MODEL) body.model = CHAT_MODEL;

  const res = http.post(`${GATEWAY_URL}/v1/chat/completions`, JSON.stringify(body), {
    headers: {
      Authorization: `Bearer ${data.token}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    responseCallback: degradeExpected,
    timeout: '10s',
  });

  // Under engine degradation, 200, 429, and 503 are graceful responses; 500/502/504 are unexpected failures.
  const isUnexpected5xx = res.status >= 500 && res.status !== 503;
  unexpected500Rate.add(isUnexpected5xx);
  if (res.status === 429 || res.status === 503) {
    degradedResponses.add(1);
  }
  check(res, {
    'degradation probe returns 200, 429, or 503 (never 500)': (r) =>
      r.status === 200 || r.status === 429 || r.status === 503,
  });
  sleep(0.5);
}
