/**
 * k6 — Bootstrap and hot read endpoints load + soak test.
 *
 * Environment variables (do NOT hardcode real secrets):
 *   GATEWAY_URL        Base URL of agentic_gateway (default: http://127.0.0.1:3001)
 *   CONTROL_PLANE_URL  Base URL of control_plane (default: http://127.0.0.1:4100)
 *   AUTH_TOKEN         Optional pre-issued bearer token
 *   USER_EMAIL         Email for login when AUTH_TOKEN is not provided
 *   USER_PASSWORD      Password for login when AUTH_TOKEN is not provided
 *   PROFILE            Scenario mode: "ramp" (50/200/1000 VUs), "soak", or "both" (default: ramp)
 *   SOAK_DURATION      Soak stage duration when PROFILE is "soak" or "both" (e.g. 30m, default: 30m)
 *   SOAK_VUS           Constant VUs during soak (default: 50)
 *   STAGE_HOLD         Hold duration per ramp tier (default: 30s)
 *   STAGE_RAMP         Ramp duration into each tier (default: 20s)
 *
 * Examples:
 *   k6 run -e GATEWAY_URL=http://127.0.0.1:3001 -e CONTROL_PLANE_URL=http://127.0.0.1:4100 \
 *     -e AUTH_TOKEN="$TOKEN" scripts/load/bootstrap_and_reads.js
 *
 *   k6 run -e PROFILE=soak -e SOAK_DURATION=30m -e SOAK_VUS=50 \
 *     -e AUTH_TOKEN="$TOKEN" scripts/load/bootstrap_and_reads.js
 */

import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';
import exec from 'k6/execution';

const GATEWAY_URL = (__ENV.GATEWAY_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
const CONTROL_PLANE_URL = (__ENV.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
const AUTH_TOKEN_ENV = __ENV.AUTH_TOKEN || '';
const USER_EMAIL = __ENV.USER_EMAIL || '';
const USER_PASSWORD = __ENV.USER_PASSWORD || '';
const PROFILE = (__ENV.PROFILE || 'ramp').toLowerCase();
const SOAK_DURATION = __ENV.SOAK_DURATION || '30m';
const SOAK_VUS = Math.max(1, Number(__ENV.SOAK_VUS || 50));
const STAGE_RAMP = __ENV.STAGE_RAMP || '20s';
const STAGE_HOLD = __ENV.STAGE_HOLD || '30s';

const http5xxRate = new Rate('http_5xx_rate');
const bootstrapDuration = new Trend('bootstrap_duration_ms', true);
const hotReadsDuration = new Trend('hot_reads_duration_ms', true);

function buildScenarios() {
  const scenarios = {};
  if (PROFILE === 'ramp' || PROFILE === 'both') {
    scenarios.tier_50 = {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: STAGE_RAMP, target: 50 },
        { duration: STAGE_HOLD, target: 50 },
        { duration: '10s', target: 0 },
      ],
      tags: { stage: 'vus_50' },
      exec: 'runHotReads',
    };
    scenarios.tier_200 = {
      executor: 'ramping-vus',
      startVUs: 0,
      startTime: '65s',
      stages: [
        { duration: STAGE_RAMP, target: 200 },
        { duration: STAGE_HOLD, target: 200 },
        { duration: '10s', target: 0 },
      ],
      tags: { stage: 'vus_200' },
      exec: 'runHotReads',
    };
    scenarios.tier_1000 = {
      executor: 'ramping-vus',
      startVUs: 0,
      startTime: '130s',
      stages: [
        { duration: STAGE_RAMP, target: 1000 },
        { duration: STAGE_HOLD, target: 1000 },
        { duration: '15s', target: 0 },
      ],
      tags: { stage: 'vus_1000' },
      exec: 'runHotReads',
    };
  }
  if (PROFILE === 'soak' || PROFILE === 'both') {
    scenarios.soak = {
      executor: 'constant-vus',
      vus: SOAK_VUS,
      duration: SOAK_DURATION,
      startTime: PROFILE === 'both' ? '200s' : '0s',
      tags: { stage: 'soak' },
      exec: 'runHotReads',
    };
  }
  if (Object.keys(scenarios).length === 0) {
    fail(`Invalid PROFILE="${PROFILE}". Use ramp, soak, or both.`);
  }
  return scenarios;
}

export const options = {
  scenarios: buildScenarios(),
  thresholds: {
    http_5xx_rate: ['rate==0'],
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:bootstrap}': ['p(95)<400', 'p(99)<1000'],
    'http_req_duration{endpoint:models}': ['p(95)<250', 'p(99)<600'],
    'http_req_duration{endpoint:cp_reads}': ['p(95)<250', 'p(99)<600'],
    ...(PROFILE === 'ramp' || PROFILE === 'both'
      ? {
          'http_req_duration{stage:vus_50}': ['p(95)<300', 'p(99)<750'],
          'http_req_duration{stage:vus_200}': ['p(95)<600', 'p(99)<1500'],
          'http_req_duration{stage:vus_1000}': ['p(95)<1500', 'p(99)<3500'],
        }
      : {}),
    ...(PROFILE === 'soak' || PROFILE === 'both'
      ? {
          'http_req_duration{stage:soak}': ['p(95)<350', 'p(99)<900'],
        }
      : {}),
  },
};

function record5xx(res) {
  http5xxRate.add(res.status >= 500 && res.status < 600);
}

export function setup() {
  if (AUTH_TOKEN_ENV) {
    return { token: AUTH_TOKEN_ENV.replace(/^Bearer\s+/i, '') };
  }
  if (!USER_EMAIL || !USER_PASSWORD) {
    fail('Set AUTH_TOKEN or both USER_EMAIL and USER_PASSWORD.');
  }
  const res = http.post(
    `${CONTROL_PLANE_URL}/api/auth/login`,
    JSON.stringify({ email: USER_EMAIL, password: USER_PASSWORD }),
    { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, timeout: '10s' }
  );
  record5xx(res);
  if (res.status !== 200) {
    fail(`Login failed with HTTP ${res.status}`);
  }
  const body = res.json();
  const token = body && (body.token || body.accessToken || body.access_token);
  if (!token) {
    fail('Login response did not contain a bearer token.');
  }
  return { token: String(token) };
}

export function runHotReads(data) {
  const authHeaders = {
    Authorization: `Bearer ${data.token}`,
    Accept: 'application/json',
  };

  const responses = http.batch([
    ['GET', `${GATEWAY_URL}/v1/bootstrap`, null, { headers: authHeaders, tags: { endpoint: 'bootstrap' }, timeout: '10s' }],
    ['GET', `${GATEWAY_URL}/v1/models`, null, { headers: authHeaders, tags: { endpoint: 'models' }, timeout: '10s' }],
    ['GET', `${CONTROL_PLANE_URL}/api/models/available`, null, { headers: authHeaders, tags: { endpoint: 'cp_reads' }, timeout: '10s' }],
    ['GET', `${CONTROL_PLANE_URL}/api/skills`, null, { headers: authHeaders, tags: { endpoint: 'cp_reads' }, timeout: '10s' }],
    ['GET', `${CONTROL_PLANE_URL}/api/connectors/state`, null, { headers: authHeaders, tags: { endpoint: 'cp_reads' }, timeout: '10s' }],
    ['GET', `${CONTROL_PLANE_URL}/api/users/me`, null, { headers: authHeaders, tags: { endpoint: 'cp_reads' }, timeout: '10s' }],
  ]);

  const labels = [
    '/v1/bootstrap',
    '/v1/models',
    '/api/models/available',
    '/api/skills',
    '/api/connectors/state',
    '/api/users/me',
  ];

  for (let i = 0; i < responses.length; i++) {
    const res = responses[i];
    record5xx(res);
    if (i === 0) {
      bootstrapDuration.add(res.timings.duration);
    } else {
      hotReadsDuration.add(res.timings.duration);
    }
    check(res, {
      [`${labels[i]} status 200`]: (r) => r.status === 200,
    });
  }

  // Brief think time proportional to scenario to avoid tight synthetic spin
  sleep(exec.scenario.name === 'soak' ? 1.0 : 0.25);
}
