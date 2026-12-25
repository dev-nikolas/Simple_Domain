import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';

import {
  AUTH_REVOKED_CHANNEL,
  invalidateUserAuthCaches,
  startAuthRevocationSubscriber,
} from '../services/auth/revocationSubscriber.mjs';
import {
  clearGatewayKeyCache,
  clearGatewayKeyCacheForUser,
  verifyGatewayKey,
} from '../services/auth/gatewayKeyVerifier.mjs';
import {
  clearRbacPolicyCache,
  evaluateRbacAccess,
} from '../services/auth/rbacPolicyGuard.mjs';
import { ModelPolicyGuard } from '../services/chat/ModelPolicyGuard.mjs';
import {
  clearSessionAuthCache,
  clearSessionAuthCacheForUser,
  resolveSessionUser,
} from '../controllers/sessionController.mjs';

class FakeRedisSubscriber extends EventEmitter {
  constructor(url, options) {
    super();
    this.url = url;
    this.options = options;
    this.connected = false;
    this.subscribed = [];
    this.unsubscribed = [];
    this.quitCalled = false;
  }

  async connect() {
    this.connected = true;
  }

  async subscribe(channel) {
    this.subscribed.push(channel);
  }

  async unsubscribe(channel) {
    this.unsubscribed.push(channel);
  }

  async quit() {
    this.quitCalled = true;
    this.connected = false;
  }
}

describe('auth:revoked Redis subscriber and cache invalidation', () => {
  it('subscribes on a dedicated client, invalidates only the revoked user, re-subscribes on ready, and stops cleanly', async () => {
    clearGatewayKeyCache();
    await clearRbacPolicyCache();

    const instances = [];
    class SpyRedis extends FakeRedisSubscriber {
      constructor(url, options) {
        super(url, options);
        instances.push(this);
      }
    }

    const revokedUsers = [];
    const handle = await startAuthRevocationSubscriber({
      redisUrl: 'redis://127.0.0.1:6379',
      RedisCtor: SpyRedis,
      onRevoked: async (userId) => {
        revokedUsers.push(userId);
      },
      logger: { warn: () => {} },
    });

    assert.equal(handle.active, true);
    assert.equal(instances.length, 1);
    const sub = instances[0];
    assert.equal(sub.options.enableOfflineQueue, false);
    assert.deepEqual(sub.subscribed, [AUTH_REVOKED_CHANNEL]);

    // Ignores blank messages and other channels.
    sub.emit('message', AUTH_REVOKED_CHANNEL, '   ');
    sub.emit('message', 'other:channel', 'usr_ignored');
    sub.emit('message', AUTH_REVOKED_CHANNEL, 'usr_target');
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(revokedUsers, ['usr_target']);

    // Re-subscribes cleanly after reconnection.
    sub.emit('ready');
    await new Promise((r) => setImmediate(r));
    assert.equal(sub.subscribed.length, 2);
    assert.ok(sub.options.retryStrategy(1) >= 1000);

    // Clean shutdown stops retries and closes socket.
    await handle.stop();
    assert.deepEqual(sub.unsubscribed, [AUTH_REVOKED_CHANNEL]);
    assert.equal(sub.quitCalled, true);
    assert.equal(sub.options.retryStrategy(2), null);
  });

  it('invalidates ModelPolicyGuard, gatewayKeyVerifier, and rbacPolicyGuard caches only for the target user', async () => {
    clearGatewayKeyCache();
    await clearRbacPolicyCache();

    const deletedRedisKeys = [];
    const cmdRedis = {
      data: new Map(),
      async get(key) {
        return this.data.get(key) ?? null;
      },
      async set(key, value) {
        this.data.set(key, value);
      },
      async scan(cursor, _m, pattern) {
        const prefix = pattern.replace(/\*$/, '');
        const matched = [...this.data.keys()].filter((k) => k.startsWith(prefix));
        return ['0', matched];
      },
      async del(...keys) {
        for (const k of keys) {
          this.data.delete(k);
          deletedRedisKeys.push(k);
        }
        return keys.length;
      },
    };

    // Populate gatewayKeyVerifier cache for two users.
    const gwFetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const userId = body.key.includes('alpha') ? 'usr_alpha' : 'usr_beta';
      return {
        ok: true,
        status: 200,
        json: async () => ({ valid: true, userId, role: 'user' }),
      };
    };
    await verifyGatewayKey('rlk_gw_alpha_secret', {
      fetchImpl: gwFetch,
      redisClient: cmdRedis,
      controlPlaneUrl: 'http://cp.test',
      internalSecret: 'x'.repeat(32),
    });
    await verifyGatewayKey('rlk_gw_beta_secret', {
      fetchImpl: gwFetch,
      redisClient: cmdRedis,
      controlPlaneUrl: 'http://cp.test',
      internalSecret: 'x'.repeat(32),
    });

    // Populate rbacPolicyGuard cache for two users.
    let rbacCalls = 0;
    const rbacFetch = async () => {
      rbacCalls += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({ allowed: true, role: 'user' }),
      };
    };
    await evaluateRbacAccess({
      userId: 'usr_alpha',
      modelId: 'm1',
      fetchImpl: rbacFetch,
      redisClient: cmdRedis,
      controlPlaneUrl: 'http://cp.test',
      internalSecret: 'x'.repeat(32),
    });
    await evaluateRbacAccess({
      userId: 'usr_beta',
      modelId: 'm1',
      fetchImpl: rbacFetch,
      redisClient: cmdRedis,
      controlPlaneUrl: 'http://cp.test',
      internalSecret: 'x'.repeat(32),
    });
    assert.equal(rbacCalls, 2);

    // Populate ModelPolicyGuard caches for two users.
    const guard = new ModelPolicyGuard({
      fetchClient: async (url, opts) => {
        const isAlpha = String(opts?.headers?.Authorization || '').includes('alpha');
        const uid = isAlpha ? 'usr_alpha' : 'usr_beta';
        return {
          ok: true,
          status: 200,
          json: async () => (url.includes('/api/user/config') ? { userId: uid, role: 'user' } : { enabledModels: ['m1'] }),
        };
      },
    });
    await guard.fetchUserConfig('Bearer token-alpha');
    await guard.fetchUserConfig('Bearer token-beta');
    assert.equal(guard._userConfigCache.size, 2);

    // Invalidate ONLY usr_alpha.
    await invalidateUserAuthCaches('usr_alpha', {
      modelPolicyGuard: guard,
      clearGatewayKeyCacheForUser,
      clearRbacPolicyCache,
      getCommandRedis: async () => cmdRedis,
    });

    // usr_alpha was evicted from ModelPolicyGuard, usr_beta stayed cached.
    assert.equal(guard._userConfigCache.size, 1);
    assert.ok(deletedRedisKeys.some((k) => k.startsWith('gwverify:')));
    assert.ok(deletedRedisKeys.some((k) => k.startsWith('rbac:usr_alpha:')));
    assert.ok(!deletedRedisKeys.some((k) => k.startsWith('rbac:usr_beta:')));

    // Re-evaluating usr_beta uses cache; usr_alpha triggers a new fetch.
    await evaluateRbacAccess({
      userId: 'usr_beta',
      modelId: 'm1',
      fetchImpl: rbacFetch,
      redisClient: cmdRedis,
      controlPlaneUrl: 'http://cp.test',
      internalSecret: 'x'.repeat(32),
    });
    assert.equal(rbacCalls, 2);

    await evaluateRbacAccess({
      userId: 'usr_alpha',
      modelId: 'm1',
      fetchImpl: rbacFetch,
      redisClient: cmdRedis,
      controlPlaneUrl: 'http://cp.test',
      internalSecret: 'x'.repeat(32),
    });
    assert.equal(rbacCalls, 3);
  });

  it('evicts sessionUserCache for revoked user and returns immediate 401 on next verify', async () => {
    clearSessionAuthCache();
    const mkRes = () => {
      const state = { status: 0, body: null };
      return {
        state,
        headersSent: false,
        writableEnded: false,
        setHeader() {},
        writeHead(status) {
          state.status = status;
          this.headersSent = true;
        },
        end(payload) {
          state.body = payload ? JSON.parse(String(payload)) : null;
          this.writableEnded = true;
        },
      };
    };

    let revoked = false;
    let calls = 0;
    const seenHeaders = [];
    const fetchImpl = async (_url, opts) => {
      calls += 1;
      seenHeaders.push(opts?.headers || {});
      if (revoked) {
        return {
          ok: false,
          status: 401,
          body: { cancel: async () => {} },
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'usr_session_alpha', role: 'user', email: 'a@test.local' } }),
      };
    };

    process.env.CONTROL_PLANE_INTERNAL_SECRET = 'internal-secret-test-value-32chars!!';
    try {
      const req = { headers: { authorization: 'Bearer tok-session-alpha' } };
      const u1 = await resolveSessionUser(req, mkRes(), { fetchImpl });
      assert.equal(u1?.id, 'usr_session_alpha');
      assert.equal(calls, 1);
      assert.equal(seenHeaders[0]['X-Internal-Secret'], 'internal-secret-test-value-32chars!!');

      // Warm hit: does not call Control Plane again.
      const u2 = await resolveSessionUser(req, mkRes(), { fetchImpl });
      assert.equal(u2?.id, 'usr_session_alpha');
      assert.equal(calls, 1);

      // Revoke via shared invalidator: forces immediate CP re-check -> 401 (not 503).
      revoked = true;
      await invalidateUserAuthCaches('usr_session_alpha', {
        clearSessionAuthCacheForUser,
      });

      const resAfter = mkRes();
      const u3 = await resolveSessionUser(req, resAfter, { fetchImpl });
      assert.equal(u3, null);
      assert.equal(calls, 2);
      assert.equal(resAfter.state.status, 401);
    } finally {
      delete process.env.CONTROL_PLANE_INTERNAL_SECRET;
      clearSessionAuthCache();
    }
  });

  it('propagates 429 with Retry-After from /api/auth/me without clearing cache or returning 401', async () => {
    clearSessionAuthCache();
    const mkRes = () => {
      const headers = {};
      const state = { status: 0, body: null, headers };
      return {
        state,
        headersSent: false,
        writableEnded: false,
        setHeader(k, v) {
          headers[String(k).toLowerCase()] = v;
        },
        writeHead(status) {
          state.status = status;
          this.headersSent = true;
        },
        end(payload) {
          state.body = payload ? JSON.parse(String(payload)) : null;
          this.writableEnded = true;
        },
      };
    };

    const fetch429 = async () => ({
      ok: false,
      status: 429,
      headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '1' : null) },
      body: { cancel: async () => {} },
    });

    const res429 = mkRes();
    const u = await resolveSessionUser(
      { headers: { authorization: 'Bearer tok-rate-limited' } },
      res429,
      { fetchImpl: fetch429 }
    );
    assert.equal(u, null);
    assert.equal(res429.state.status, 429);
    assert.equal(res429.state.headers['retry-after'], '1');
    clearSessionAuthCache();
  });
});
