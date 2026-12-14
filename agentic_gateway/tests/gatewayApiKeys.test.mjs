import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  extractGatewayKey,
  sanitizeOutboundHeaders,
  verifyGatewayKey,
  clearGatewayKeyCache,
} from '../services/auth/gatewayKeyVerifier.mjs';
import { createRouter } from '../routes/router.mjs';

test('gatewayKeyVerifier - extrae rlk_gw_* y sanitiza headers salientes', () => {
  assert.equal(
    extractGatewayKey({ headers: { 'x-relic-gateway-key': 'rlk_gw_abcd1234_secret' } }),
    'rlk_gw_abcd1234_secret'
  );
  assert.equal(
    extractGatewayKey({ headers: { authorization: 'Bearer rlk_gw_abcd1234_secret' } }),
    'rlk_gw_abcd1234_secret'
  );
  assert.equal(
    extractGatewayKey({ headers: { authorization: 'Bearer eyJ_jwt_token' } }),
    null
  );

  const clean = sanitizeOutboundHeaders({
    'X-Relic-Gateway-Key': 'rlk_gw_abcd1234_secret',
    Authorization: 'Bearer rlk_gw_abcd1234_secret',
    'Content-Type': 'application/json',
  });
  assert.equal(clean['X-Relic-Gateway-Key'], undefined);
  assert.equal(clean.Authorization, undefined);
  assert.equal(clean['Content-Type'], 'application/json');
});

test('gatewayKeyVerifier - valida contra control_plane y rechaza clave revocada', async () => {
  clearGatewayKeyCache();
  let revoked = false;
  const fakeFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (!revoked && body.key === 'rlk_gw_11223344_valid') {
      return new Response(JSON.stringify({ valid: true, userId: 'usr_1', role: 'user', cloudAccess: false }), { status: 200 });
    }
    return new Response(JSON.stringify({ valid: false }), { status: 200 });
  };

  const okRes = await verifyGatewayKey('rlk_gw_11223344_valid', { fetchImpl: fakeFetch });
  assert.equal(okRes.valid, true);
  assert.equal(okRes.userId, 'usr_1');

  revoked = true;
  clearGatewayKeyCache();
  const revRes = await verifyGatewayKey('rlk_gw_11223344_valid', { fetchImpl: fakeFetch });
  assert.equal(revRes.valid, false);
});

test('Router - rechaza clave rlk_gw_* inválida con 401 e impide rutas admin a usuario regular', async (t) => {
  clearGatewayKeyCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('/api/internal/gateway-keys/verify')) {
      return new Response(JSON.stringify({ valid: false }), { status: 200 });
    }
    if (String(url).includes('/api/auth/me')) {
      return new Response(JSON.stringify({ user: { id: 'usr_2', role: 'user' } }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  };

  const handler = createRouter({
    sessionStore: { list: () => [] },
    relicMemoryStore: { getAll: () => [] },
    allTools: [],
  });
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    globalThis.fetch = originalFetch;
    server.close();
  });

  const port = server.address().port;
  const invalidRes = await originalFetch(`http://127.0.0.1:${port}/v1/models`, {
    headers: { 'X-Relic-Gateway-Key': 'rlk_gw_00000000_revoked' },
  });
  assert.equal(invalidRes.status, 401);

  const nonAdminRes = await originalFetch(`http://127.0.0.1:${port}/v1/models/activate`, {
    method: 'POST',
    headers: { Authorization: 'Bearer regular-user-jwt', 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId: 'qwen-0.5b' }),
  });
  assert.equal(nonAdminRes.status, 403);
});
