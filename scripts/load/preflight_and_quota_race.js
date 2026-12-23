/**
 * k6 — Internal chat preflight auth/rate-limit exemption & atomic quota race test.
 *
 * Environment variables (do NOT hardcode real secrets):
 *   CONTROL_PLANE_URL      Base URL of the control plane (default: http://127.0.0.1:4100)
 *   USER_EMAIL             Email of a non-admin user with a finite token_limit (required unless AUTH_TOKEN is set)
 *   USER_PASSWORD          Password for USER_EMAIL (required unless AUTH_TOKEN is set)
 *   AUTH_TOKEN             Optional pre-issued bearer token for the target user
 *   INTERNAL_SECRET        Shared X-Internal-Secret matching CONTROL_PLANE_INTERNAL_SECRET (required)
 *   REQUESTED_MAX_TOKENS   Tokens requested per preflight reservation (default: 200)
 *   TOKEN_LIMIT            Optional explicit token_limit fallback when subscription.limit is null
 *   RACE_VUS               Parallel VUs for quota race burst, recommended 10-20 (default: 15)
 *   RATE_LIMIT_BURST_REQS  Requests sent in the internal-secret rate-limit exemption burst (default: 80)
 *
 * Example:
 *   k6 run \
 *     -e CONTROL_PLANE_URL=http://127.0.0.1:4100 \
 *     -e USER_EMAIL=loadtest@example.com \
 *     -e USER_PASSWORD="$LOADTEST_PASSWORD" \
 *     -e INTERNAL_SECRET="$CONTROL_PLANE_INTERNAL_SECRET" \
 *     -e RACE_VUS=15 \
 *     -e REQUESTED_MAX_TOKENS=200 \
 *     scripts/load/preflight_and_quota_race.js
 */

import http from 'k6/http';
import { check, fail } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import exec from 'k6/execution';

const CONTROL_PLANE_URL = (__ENV.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
const USER_EMAIL = __ENV.USER_EMAIL || '';
const USER_PASSWORD = __ENV.USER_PASSWORD || '';
const AUTH_TOKEN_ENV = __ENV.AUTH_TOKEN || '';
const INTERNAL_SECRET = __ENV.INTERNAL_SECRET || '';
const REQUESTED_MAX_TOKENS = Math.max(1, Number(__ENV.REQUESTED_MAX_TOKENS || 200));
const TOKEN_LIMIT_ENV = __ENV.TOKEN_LIMIT ? Number(__ENV.TOKEN_LIMIT) : null;
const RACE_VUS = Math.min(20, Math.max(10, Number(__ENV.RACE_VUS || 15)));
const RATE_LIMIT_BURST_REQS = Math.max(20, Number(__ENV.RATE_LIMIT_BURST_REQS || 80));

const server5xxRate = new Rate('server_5xx_rate');
const unauthRejectedRate = new Rate('preflight_no_secret_401_rate');
const internalRateLimitedRate = new Rate('internal_rate_limited_rate');
const quotaExceededInvariantRate = new Rate('quota_invariant_violated_rate');
const raceReservedCount = new Counter('quota_race_reserved_count');
const raceRejectedCount = new Counter('quota_race_rejected_count');
const preflightLatencyMs = new Trend('preflight_latency_ms', true);
const raceLatencyMs = new Trend('quota_race_latency_ms', true);

const status401Only = http.expectedStatuses(401);
const status200Only = http.expectedStatuses(200);

export const options = {
  scenarios: {
    preflight_no_secret: {
      executor: 'per-vu-iterations',
      vus: 5,
      iterations: 2,
      startTime: '0s',
      maxDuration: '30s',
      exec: 'testNoInternalSecret',
      tags: { stage: 'auth_check' },
    },
    preflight_internal_exempt: {
      executor: 'shared-iterations',
      vus: 10,
      iterations: RATE_LIMIT_BURST_REQS,
      startTime: '3s',
      maxDuration: '45s',
      exec: 'testInternalSecretExempt',
      tags: { stage: 'rate_limit_exempt' },
    },
    quota_race_burst: {
      executor: 'per-vu-iterations',
      vus: RACE_VUS,
      iterations: 1,
      startTime: '15s',
      maxDuration: '30s',
      exec: 'testQuotaRaceBurst',
      tags: { stage: 'quota_race' },
    },
  },
  thresholds: {
    server_5xx_rate: ['rate==0'],
    preflight_no_secret_401_rate: ['rate==1'],
    internal_rate_limited_rate: ['rate==0'],
    quota_invariant_violated_rate: ['rate==0'],
    'http_req_duration{stage:auth_check}': ['p(95)<250', 'p(99)<600'],
    'http_req_duration{stage:rate_limit_exempt}': ['p(95)<250', 'p(99)<600'],
    'http_req_duration{stage:quota_race}': ['p(95)<500', 'p(99)<1200'],
  },
};

function safeJson(res) {
  try {
    return res.json();
  } catch {
    return null;
  }
}

function record5xx(res) {
  server5xxRate.add(res.status >= 500 && res.status < 600);
}

function loginOrUseToken() {
  if (AUTH_TOKEN_ENV) {
    return AUTH_TOKEN_ENV.replace(/^Bearer\s+/i, '');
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
  const ok = check(res, {
    'login status 200': (r) => r.status === 200,
  });
  if (!ok) {
    fail(`Login failed with HTTP ${res.status}`);
  }
  const body = safeJson(res);
  const token = body && (body.token || body.accessToken || body.access_token);
  if (!token) {
    fail('Login response did not contain a bearer token.');
  }
  return String(token);
}

function fetchSubscription(token) {
  const res = http.get(`${CONTROL_PLANE_URL}/api/user/subscription/me`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    timeout: '10s',
  });
  record5xx(res);
  const body = safeJson(res) || {};
  return {
    status: res.status,
    used: Number(body.used ?? 0),
    limit: body.limit !== null && body.limit !== undefined ? Number(body.limit) : TOKEN_LIMIT_ENV,
    remaining: body.remaining !== null && body.remaining !== undefined ? Number(body.remaining) : null,
    exempt: Boolean(body.exempt),
    unlimited: Boolean(body.unlimited),
  };
}

export function setup() {
  if (!INTERNAL_SECRET) {
    fail('INTERNAL_SECRET environment variable is required.');
  }
  const token = loginOrUseToken();
  const baseline = fetchSubscription(token);
  if (baseline.status !== 200) {
    fail(`Failed to fetch baseline subscription: HTTP ${baseline.status}`);
  }
  return {
    token,
    runId: `${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    baseline,
  };
}

export function testNoInternalSecret(data) {
  const res = http.get(
    `${CONTROL_PLANE_URL}/api/internal/chat-preflight?maxTokens=${REQUESTED_MAX_TOKENS}`,
    {
      headers: { Authorization: `Bearer ${data.token}`, Accept: 'application/json' },
      responseCallback: status401Only,
      timeout: '5s',
    }
  );
  record5xx(res);
  const rejected = res.status === 401;
  unauthRejectedRate.add(rejected);
  check(res, {
    'chat-preflight without X-Internal-Secret returns 401': (r) => r.status === 401,
  });
}

export function testInternalSecretExempt(data) {
  const res = http.get(
    `${CONTROL_PLANE_URL}/api/internal/chat-preflight?maxTokens=${REQUESTED_MAX_TOKENS}`,
    {
      headers: {
        Authorization: `Bearer ${data.token}`,
        'X-Internal-Secret': INTERNAL_SECRET,
        Accept: 'application/json',
      },
      responseCallback: status200Only,
      timeout: '5s',
    }
  );
  record5xx(res);
  preflightLatencyMs.add(res.timings.duration);
  internalRateLimitedRate.add(res.status === 429);
  check(res, {
    'chat-preflight with X-Internal-Secret returns 200': (r) => r.status === 200,
    'chat-preflight with X-Internal-Secret is exempt from 429': (r) => r.status !== 429,
  });
}

export function testQuotaRaceBurst(data) {
  const refId = `race-${data.runId}-vu${exec.vu.idInTest}`;
  const url = `${CONTROL_PLANE_URL}/api/internal/chat-preflight?maxTokens=${REQUESTED_MAX_TOKENS}&reserve=true&referenceId=${encodeURIComponent(refId)}`;
  const res = http.get(url, {
    headers: {
      Authorization: `Bearer ${data.token}`,
      'X-Internal-Secret': INTERNAL_SECRET,
      Accept: 'application/json',
    },
    responseCallback: status200Only,
    timeout: '10s',
  });
  record5xx(res);
  raceLatencyMs.add(res.timings.duration);
  internalRateLimitedRate.add(res.status === 429);

  const body = safeJson(res) || {};
  const quota = body.quota || {};
  const quotaStatus = Number(body.quotaStatusCode ?? (body.ok ? 200 : 0));
  const used = quota.used !== undefined ? Number(quota.used) : null;
  const limit = quota.limit !== null && quota.limit !== undefined
    ? Number(quota.limit)
    : data.baseline.limit;

  if (quotaStatus === 200) {
    raceReservedCount.add(1);
  } else if (quotaStatus === 402) {
    raceRejectedCount.add(1);
  }

  const withinLimit = limit === null || !Number.isFinite(limit) || used === null || used <= limit;
  quotaExceededInvariantRate.add(!withinLimit);

  check(res, {
    'race preflight HTTP 200': (r) => r.status === 200,
    'race quota decision is 200 or 402': () => quotaStatus === 200 || quotaStatus === 402,
    'race used tokens never exceed token_limit': () => withinLimit,
  });
}

export function teardown(data) {
  const finalSub = fetchSubscription(data.token);
  const limit = finalSub.limit !== null && finalSub.limit !== undefined
    ? Number(finalSub.limit)
    : data.baseline.limit;
  const withinLimit = finalSub.exempt || finalSub.unlimited || limit === null || !Number.isFinite(limit)
    ? true
    : finalSub.used <= limit;

  quotaExceededInvariantRate.add(!withinLimit);
  check(finalSub, {
    'final subscription check status 200': (s) => s.status === 200,
    'final used tokens <= token_limit': () => withinLimit,
  });

  if (!withinLimit) {
    console.error(
      `[quota_race] VIOLATION: used=${finalSub.used} > token_limit=${limit} (baseline=${data.baseline.used})`
    );
  } else {
    console.log(
      `[quota_race] OK: baseline=${data.baseline.used} final=${finalSub.used} limit=${limit ?? 'unlimited'}`
    );
  }
}
