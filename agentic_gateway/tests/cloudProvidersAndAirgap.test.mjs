import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { classifyModelOrigin } from '../services/models/modelOriginClassifier.mjs';
import { invokeExternalProvider, buildProviderRequest } from '../services/providers/cloudAdapters.mjs';
import { createRouter } from '../routes/router.mjs';

test('modelOriginClassifier - clasifica local, vps y cloud con bloqueo air-gapped', () => {
  const local = classifyModelOrigin('qwen2.5-1.5b-instruct', { networkMode: 'local_only', cloudAccess: false });
  assert.equal(local.origin, 'local');
  assert.equal(local.provider, 'relic_local');
  assert.equal(local.blockedReason, null);

  const vps = classifyModelOrigin('vps:llama3-8b', { networkMode: 'local_only', cloudAccess: false });
  assert.equal(vps.origin, 'vps');
  assert.equal(vps.provider, 'vps_ssh');
  assert.equal(vps.blockedReason, null);

  const cloudAirgap = classifyModelOrigin('bedrock:anthropic.claude-3-5-sonnet', { networkMode: 'local_only', cloudAccess: true });
  assert.equal(cloudAirgap.origin, 'cloud');
  assert.equal(cloudAirgap.provider, 'aws_bedrock');
  assert.equal(cloudAirgap.blockedReason, 'AIRGAPPED_MODE_ACTIVE');

  const cloudNoPerm = classifyModelOrigin('azure:gpt-4o', { networkMode: 'hybrid', cloudAccess: false });
  assert.equal(cloudNoPerm.origin, 'cloud');
  assert.equal(cloudNoPerm.provider, 'azure_openai');
  assert.equal(cloudNoPerm.blockedReason, 'CLOUD_ACCESS_BLOCKED');
});

test('cloudAdapters - bloqueo air-gapped 403 antes de red (0 llamadas fetch)', async () => {
  let fetchCount = 0;
  const spyFetch = async () => {
    fetchCount += 1;
    return new Response('{}', { status: 200 });
  };

  const airgap = await invokeExternalProvider({
    userId: 'usr_1',
    provider: 'aws_bedrock',
    networkMode: 'local_only',
    cloudAccess: true,
    payload: { model: 'bedrock:claude', messages: [{ role: 'user', content: 'hi' }] },
    fetchImpl: spyFetch,
  });
  assert.equal(airgap.ok, false);
  assert.equal(airgap.status, 403);
  assert.equal(airgap.code, 'AIRGAPPED_MODE_ACTIVE');
  assert.equal(fetchCount, 0);

  const noPerm = await invokeExternalProvider({
    userId: 'usr_1',
    provider: 'azure_openai',
    networkMode: 'hybrid',
    cloudAccess: false,
    payload: { model: 'azure:gpt-4o', messages: [{ role: 'user', content: 'hi' }] },
    fetchImpl: spyFetch,
  });
  assert.equal(noPerm.ok, false);
  assert.equal(noPerm.status, 403);
  assert.equal(noPerm.code, 'CLOUD_ACCESS_BLOCKED');
  assert.equal(fetchCount, 0);
});

test('cloudAdapters - resuelve credenciales, adapta Bedrock/Azure/BYOK y jamás filtra rlk_gw_*', async () => {
  const captured = [];
  const mockFetch = async (url, opts) => {
    captured.push({ url, headers: opts.headers, body: JSON.parse(opts.body) });
    if (String(url).includes('/api/internal/external-credentials/resolve')) {
      const reqBody = JSON.parse(opts.body);
      if (reqBody.provider === 'missing_prov') {
        return new Response(JSON.stringify({ allowed: false, code: 'EXTERNAL_CREDENTIAL_MISSING' }), { status: 200 });
      }
      return new Response(JSON.stringify({
        allowed: true,
        provider: reqBody.provider,
        secret: 'ext-secret-123',
        region: 'us-east-1',
        endpoint: 'https://mi-recurso.openai.azure.com',
        deployment: 'gpt-4o-prod',
        timeoutMs: 15000,
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 });
  };

  for (const [provider, model] of [
    ['aws_bedrock', 'bedrock:anthropic.claude-3-5-sonnet'],
    ['azure_openai', 'azure:gpt-4o'],
    ['gemini', 'gemini:gemini-2.5-flash'],
  ]) {
    const res = await invokeExternalProvider({
      userId: 'usr_1',
      provider,
      networkMode: 'hybrid',
      cloudAccess: true,
      payload: { model, messages: [{ role: 'user', content: 'hola' }] },
      incomingHeaders: { 'X-Relic-Gateway-Key': 'rlk_gw_12345678_secret', Authorization: 'Bearer rlk_gw_12345678_secret' },
      fetchImpl: mockFetch,
    });
    assert.equal(res.ok, true);
  }

  const outboundCalls = captured.filter((c) => !String(c.url).includes('/api/internal/'));
  assert.equal(outboundCalls.length, 3);
  for (const call of outboundCalls) {
    assert.equal(call.headers['X-Relic-Gateway-Key'], undefined);
    assert.equal(call.headers['x-relic-gateway-key'], undefined);
    assert.ok(!String(call.headers.Authorization || '').includes('rlk_gw_'));
  }

  const spec = buildProviderRequest({
    provider: 'azure_openai',
    credential: { secret: 'az-key', endpoint: 'https://my.openai.azure.com', deployment: 'dep1' },
    payload: { messages: [{ role: 'user', content: 'hi' }] },
    incomingHeaders: { 'X-Relic-Gateway-Key': 'rlk_gw_leak' },
  });
  assert.equal(spec.headers['api-key'], 'az-key');
  assert.equal(spec.headers['X-Relic-Gateway-Key'], undefined);
});

test('securityGuard - rechaza credencial externa como auth del gateway con 401 INVALID_GATEWAY_AUTH', async (t) => {
  const handler = createRouter({
    sessionStore: { list: () => [] },
    relicMemoryStore: { getAll: () => [] },
    allTools: [],
  });
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  const port = server.address().port;
  const res = await fetch(`http://127.0.0.1:${port}/v1/connection/profile`, {
    headers: { Authorization: 'Bearer AIzaSyDummyExternalGoogleKey' },
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.code, 'INVALID_GATEWAY_AUTH');
});
