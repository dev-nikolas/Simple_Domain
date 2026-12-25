// Dedicated Redis pub/sub subscriber for real-time auth cache invalidation.
import { REDIS_URL } from '../../config.mjs';

export const AUTH_REVOKED_CHANNEL = 'auth:revoked';

const RETRY_BASE_MS = 1_000;
const RETRY_MAX_MS = 30_000;

export async function invalidateUserAuthCaches(userId, {
  modelPolicyGuard = null,
  clearGatewayKeyCacheForUser = null,
  clearRbacPolicyCache = null,
  clearSessionAuthCacheForUser = null,
  getCommandRedis = null,
} = {}) {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return false;

  const cmdRedis = typeof getCommandRedis === 'function'
    ? await getCommandRedis().catch(() => null)
    : null;

  if (typeof clearSessionAuthCacheForUser === 'function') {
    clearSessionAuthCacheForUser(cleanUserId);
  }
  if (modelPolicyGuard && typeof modelPolicyGuard.clearCachesForUser === 'function') {
    modelPolicyGuard.clearCachesForUser(cleanUserId);
  }
  if (typeof clearGatewayKeyCacheForUser === 'function') {
    await clearGatewayKeyCacheForUser(cleanUserId, { redisClient: cmdRedis });
  }
  if (typeof clearRbacPolicyCache === 'function') {
    await clearRbacPolicyCache(cleanUserId, { redisClient: cmdRedis });
  }
  return true;
}

export async function startAuthRevocationSubscriber({
  redisUrl = process.env.REDIS_URL || REDIS_URL || '',
  onRevoked = async () => {},
  RedisCtor = null,
  logger = console,
} = {}) {
  const url = String(redisUrl || '').trim();
  if (!url) {
    return { active: false, stop: async () => {} };
  }

  let Ctor = RedisCtor;
  if (!Ctor) {
    try {
      const mod = await import('ioredis');
      Ctor = mod.default || mod.Redis || mod;
    } catch (err) {
      logger.warn?.('[AuthRevocation] ioredis no disponible:', err?.message || err);
      return { active: false, stop: async () => {} };
    }
  }

  let stopped = false;
  let subscribing = false;

  const sub = new Ctor(url, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    retryStrategy: (times) => {
      if (stopped) return null;
      return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(2, Math.max(0, times - 1)));
    },
  });

  const subscribeChannel = async () => {
    if (stopped || subscribing) return;
    subscribing = true;
    try {
      await sub.subscribe(AUTH_REVOKED_CHANNEL);
    } catch (err) {
      logger.warn?.(`[AuthRevocation] Error suscribiendo a ${AUTH_REVOKED_CHANNEL}:`, err?.message || err);
    } finally {
      subscribing = false;
    }
  };

  sub.on('message', (channel, payload) => {
    if (stopped || channel !== AUTH_REVOKED_CHANNEL) return;
    const userId = String(payload || '').trim();
    if (!userId) return;
    Promise.resolve()
      .then(() => onRevoked(userId))
      .catch((err) => {
        logger.warn?.('[AuthRevocation] Error invalidando cachés:', err?.message || err);
      });
  });

  sub.on('ready', () => {
    if (!stopped) {
      void subscribeChannel();
    }
  });

  sub.on('error', (err) => {
    if (!stopped) {
      logger.warn?.('[AuthRevocation] Redis subscriber error:', err?.message || err);
    }
  });

  try {
    await sub.connect();
    await subscribeChannel();
  } catch (err) {
    logger.warn?.('[AuthRevocation] Conexión inicial Redis fallida (reintento automático):', err?.message || err);
  }

  const stop = async () => {
    if (stopped) return;
    stopped = true;
    try {
      if (typeof sub.unsubscribe === 'function') {
        await sub.unsubscribe(AUTH_REVOKED_CHANNEL).catch(() => {});
      }
      if (typeof sub.quit === 'function') {
        await sub.quit();
      } else if (typeof sub.disconnect === 'function') {
        sub.disconnect();
      }
    } catch {
      try {
        sub.disconnect?.();
      } catch {
        // ignore close errors during shutdown
      }
    }
  };

  return { active: true, client: sub, stop };
}
