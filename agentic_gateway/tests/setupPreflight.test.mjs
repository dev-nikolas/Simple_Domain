import test from 'node:test';
import assert from 'node:assert/strict';
import { runSetupPreflight } from '../services/setup/preflightService.mjs';

test('preflightService - reporta servicios sanos con nombres canónicos', async () => {
  const fakeFetch = async (url) => {
    if (url.endsWith('/api/setup/status')) {
      return new Response(JSON.stringify({ initialized: false, requiresSetup: true }), { status: 200 });
    }
    if (url.endsWith('/health')) {
      return new Response(JSON.stringify({ status: 'ok', warmed_up: true, activeModelId: 'qwen-0.5b' }), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };

  const fakeRedis = async () => ({ ping: async () => 'PONG' });

  const report = await runSetupPreflight({
    activeModelsService: { modelsDir: process.cwd(), getActiveModelId: () => 'qwen-0.5b' },
    activeRuntimeManager: { getActiveEngineUrl: () => 'http://127.0.0.1:8080' },
    fetchImpl: fakeFetch,
    getRedisClientFn: fakeRedis,
  });

  assert.equal(report.postgres.ok, true);
  assert.equal(report.postgres.requiresSetup, true);
  assert.equal(report.redis.ok, true);
  assert.equal(report.engineOnline, true);
  assert.equal(report.engineWarmedUp, true);
  assert.equal(report.activeModelId, 'qwen-0.5b');
  assert.equal(typeof report.diskFreeBytes, 'number');
  assert.equal(report.hardware.ok, true);
});

test('preflightService - degradación controlada cuando motor RELIC está apagado', async () => {
  const fakeFetch = async (url) => {
    if (url.endsWith('/api/setup/status')) {
      return new Response(JSON.stringify({ initialized: true, requiresSetup: false }), { status: 200 });
    }
    throw new Error('ECONNREFUSED');
  };

  const report = await runSetupPreflight({
    activeModelsService: { modelsDir: process.cwd() },
    activeRuntimeManager: { getActiveEngineUrl: () => 'http://127.0.0.1:8080' },
    fetchImpl: fakeFetch,
    getRedisClientFn: async () => null,
  });

  assert.equal(report.postgres.ok, true);
  assert.equal(report.redis.ok, false);
  assert.equal(report.engineOnline, false);
  assert.equal(report.engineWarmedUp, false);
});
