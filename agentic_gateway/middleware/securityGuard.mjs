// Simple Domain — Security Guard Middleware (Rate Limiting, Concurrent SSE Streams & Heartbeat)
// Usa ioredis cuando REDIS_URL está configurado y disponible; si no, cae de forma segura a memoria local.

import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { createGatewayHeartbeat } from '../services/gatewayHeartbeat.mjs';
import { extractGatewayKey, verifyGatewayKey } from '../services/auth/gatewayKeyVerifier.mjs';

const MAX_RATE_LIMIT_ENTRIES = 10_000;
const REDIS_RETRY_BASE_MS = 5_000;
const REDIS_RETRY_MAX_MS = 60_000;

const ACQUIRE_SLOT_LUA = `
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])
local cur = tonumber(redis.call('GET', key) or '0')
if cur >= limit then
  return {0, cur}
end
local nextVal = redis.call('INCR', key)
redis.call('EXPIRE', key, ttl)
return {1, nextVal}
`;

const RELEASE_SLOT_LUA = `
local key = KEYS[1]
local cur = tonumber(redis.call('GET', key) or '0')
if cur <= 1 then
  redis.call('DEL', key)
  return 0
end
local nextVal = redis.call('DECR', key)
if nextVal <= 0 then
  redis.call('DEL', key)
  return 0
end
return nextVal
`;

const rateLimitMemory = new Map(); // key -> { count, resetAt }
const streamSlotsMemory = new Map(); // userKey -> count
let totalActiveStreams = 0;

let redisClient = null;
let redisAvailable = false;
let redisNextRetryAt = 0;
let redisRetryDelayMs = REDIS_RETRY_BASE_MS;
let redisConnectingPromise = null;

function isTrustedProxy() {
  const flag = String(process.env.TRUST_PROXY || '').trim().toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'yes';
}

export async function getRedisClient() {
  const redisUrl = String(process.env.REDIS_URL || config.REDIS_URL || '').trim();
  if (!redisUrl) return null;
  if (redisClient && redisAvailable) return redisClient;
  const now = Date.now();
  if (now < redisNextRetryAt) return null;
  if (redisConnectingPromise) return redisConnectingPromise;

  redisConnectingPromise = (async () => {
    try {
      if (redisClient) {
        try {
          redisClient.disconnect();
        } catch {
          // ignore
        }
        redisClient = null;
      }
      const mod = await import('ioredis');
      const Redis = mod.default || mod.Redis || mod;
      const client = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: 2000,
      });
      client.on('error', (err) => {
        redisAvailable = false;
        redisNextRetryAt = Date.now() + redisRetryDelayMs;
        redisRetryDelayMs = Math.min(REDIS_RETRY_MAX_MS, redisRetryDelayMs * 2);
        console.warn('[SecurityGuard] Redis error (usando fallback en memoria):', err?.message || err);
      });
      client.on('end', () => {
        redisAvailable = false;
      });
      client.on('ready', () => {
        redisAvailable = true;
        redisRetryDelayMs = REDIS_RETRY_BASE_MS;
        redisNextRetryAt = 0;
      });
      await client.connect();
      redisClient = client;
      redisAvailable = true;
      redisRetryDelayMs = REDIS_RETRY_BASE_MS;
      redisNextRetryAt = 0;
      return redisClient;
    } catch (err) {
      redisAvailable = false;
      redisNextRetryAt = Date.now() + redisRetryDelayMs;
      redisRetryDelayMs = Math.min(REDIS_RETRY_MAX_MS, redisRetryDelayMs * 2);
      console.warn('[SecurityGuard] ioredis no disponible o inaccesible, usando memoria:', err?.message || err);
      return null;
    } finally {
      redisConnectingPromise = null;
    }
  })();

  return redisConnectingPromise;
}

export async function closeRedisClient() {
  redisAvailable = false;
  redisNextRetryAt = 0;
  redisRetryDelayMs = REDIS_RETRY_BASE_MS;
  const current = redisClient;
  redisClient = null;
  if (!current) return;
  try {
    if (typeof current.quit === 'function') {
      await current.quit();
    } else if (typeof current.disconnect === 'function') {
      current.disconnect();
    }
  } catch {
    try {
      current.disconnect?.();
    } catch {
      // ignore
    }
  }
}

export function extractClientKey(req) {
  const authedUserId = req?.gatewayUser?.userId;
  if (authedUserId && String(authedUserId).trim()) {
    return `u:${String(authedUserId).trim()}`;
  }
  const gwKey = extractGatewayKey(req);
  if (gwKey) {
    const digest = crypto.createHash('sha256').update(String(gwKey)).digest('hex').slice(0, 16);
    return `gw:${digest}`;
  }
  const auth = req?.headers?.authorization;
  if (auth && String(auth).trim()) {
    const digest = crypto.createHash('sha256').update(String(auth)).digest('hex').slice(0, 16);
    return `tok:${digest}`;
  }
  const forwarded = isTrustedProxy() ? req?.headers?.['x-forwarded-for'] : null;
  const ip = forwarded
    ? String(forwarded).split(',')[0].trim()
    : req?.socket?.remoteAddress || req?.connection?.remoteAddress || 'local';
  return `ip:${ip}`;
}

function checkRateLimitInMemory(key, limit, windowSec) {
  const now = Date.now();
  if (rateLimitMemory.size >= MAX_RATE_LIMIT_ENTRIES) {
    for (const [k, v] of rateLimitMemory.entries()) {
      if (now >= v.resetAt) rateLimitMemory.delete(k);
    }
    while (rateLimitMemory.size >= MAX_RATE_LIMIT_ENTRIES) {
      const oldestKey = rateLimitMemory.keys().next().value;
      if (oldestKey === undefined) break;
      rateLimitMemory.delete(oldestKey);
    }
  }
  let entry = rateLimitMemory.get(key);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + windowSec * 1000 };
  } else {
    rateLimitMemory.delete(key);
  }
  entry.count += 1;
  rateLimitMemory.set(key, entry);
  const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  return { count: entry.count, retryAfter };
}

/**
 * Aplica rate limiting por ventana fija. Responde HTTP 429 con Retry-After si se excede el límite.
 * @returns {Promise<boolean>} true si la petición está permitida; false si ya se envió 429.
 */
export async function checkRateLimit(req, res, { keyPrefix = 'rl', limit = 120, windowSec = 60 } = {}) {
  const clientKey = extractClientKey(req);
  const fullKey = `${keyPrefix}:${clientKey}`;
  let count = 0;
  let retryAfter = windowSec;

  const client = await getRedisClient();
  if (client) {
    try {
      count = await client.incr(fullKey);
      if (count === 1) {
        await client.expire(fullKey, windowSec);
      } else {
        const ttl = await client.ttl(fullKey);
        if (ttl > 0) retryAfter = ttl;
      }
    } catch (err) {
      console.warn('[SecurityGuard] Redis rate limit falló, usando memoria:', err?.message || err);
      const mem = checkRateLimitInMemory(fullKey, limit, windowSec);
      count = mem.count;
      retryAfter = mem.retryAfter;
    }
  } else {
    const mem = checkRateLimitInMemory(fullKey, limit, windowSec);
    count = mem.count;
    retryAfter = mem.retryAfter;
  }

  if (count > limit) {
    if (typeof res.setHeader === 'function') {
      res.setHeader('Retry-After', String(retryAfter));
    }
    sendJson(
      res,
      429,
      { error: 'Demasiadas peticiones. Intenta de nuevo más tarde.', retryAfter },
      req
    );
    return false;
  }
  return true;
}

/**
 * Adquiere un slot de stream SSE concurrente para el usuario/IP dado.
 */
export async function acquireStreamSlot(userKey, maxStreams = config.MAX_CONCURRENT_STREAMS_PER_USER || 3) {
  const key = String(userKey || 'anonymous');
  const limit = Math.max(1, Number(maxStreams) || 3);
  const redisKey = `streams:${key}`;
  const client = await getRedisClient();

  if (client && typeof client.eval === 'function') {
    try {
      const result = await client.eval(ACQUIRE_SLOT_LUA, 1, redisKey, String(limit), '300');
      const allowed = Number(result?.[0]) === 1;
      const active = Math.max(0, Number(result?.[1]) || 0);
      if (!allowed) {
        return { allowed: false, active: limit, limit };
      }
      totalActiveStreams += 1;
      return { allowed: true, active, limit };
    } catch (err) {
      console.warn('[SecurityGuard] Redis acquireStreamSlot falló, usando memoria:', err?.message || err);
    }
  }

  const current = streamSlotsMemory.get(key) || 0;
  if (current >= limit) {
    return { allowed: false, active: current, limit };
  }
  const next = current + 1;
  streamSlotsMemory.set(key, next);
  totalActiveStreams += 1;
  return { allowed: true, active: next, limit };
}

/**
 * Libera un slot de stream SSE concurrente para el usuario/IP dado.
 */
export async function releaseStreamSlot(userKey) {
  const key = String(userKey || 'anonymous');
  const redisKey = `streams:${key}`;
  const client = await getRedisClient();

  if (client && typeof client.eval === 'function') {
    try {
      await client.eval(RELEASE_SLOT_LUA, 1, redisKey);
      totalActiveStreams = Math.max(0, totalActiveStreams - 1);
      return;
    } catch (err) {
      console.warn('[SecurityGuard] Redis releaseStreamSlot falló, usando memoria:', err?.message || err);
    }
  }

  const current = streamSlotsMemory.get(key) || 0;
  if (current <= 1) {
    streamSlotsMemory.delete(key);
  } else {
    streamSlotsMemory.set(key, current - 1);
  }
  totalActiveStreams = Math.max(0, totalActiveStreams - 1);
}

export function getActiveStreamsCount() {
  return totalActiveStreams;
}

export function getRateLimitMemorySize() {
  return rateLimitMemory.size;
}

export function resetSecurityGuardState() {
  rateLimitMemory.clear();
  streamSlotsMemory.clear();
  totalActiveStreams = 0;
  redisNextRetryAt = 0;
  redisRetryDelayMs = REDIS_RETRY_BASE_MS;
}

/**
 * Envía heartbeat periódico (cada 10s por defecto) al Control Plane.
 */
export function startGatewayHeartbeat(options = {}) {
  return createGatewayHeartbeat({
    ...options,
    getRedisClient,
    getActiveStreamsCount,
  });
}

const EXTERNAL_KEY_PREFIX_RE = /^(?:AIza|sk-|AKIA|ASIA|ghp_|hf_)/i;

export async function authenticateGatewayRequest(req, res, { fetchImpl = globalThis.fetch } = {}) {
  const rawExplicitGw = req?.headers?.['x-relic-gateway-key'];
  if (rawExplicitGw && !String(rawExplicitGw).trim().startsWith('rlk_gw_')) {
    sendJson(res, 401, { error: 'Credencial inválida para el gateway.', code: 'INVALID_GATEWAY_AUTH' }, req);
    return null;
  }

  const gwKey = extractGatewayKey(req);
  if (gwKey) {
    const redis = await getRedisClient();
    const verified = await verifyGatewayKey(gwKey, { fetchImpl, redisClient: redis });
    if (!verified?.valid) {
      sendJson(res, 401, { error: 'API Key de gateway inválida o revocada', code: 'INVALID_GATEWAY_AUTH' }, req);
      return null;
    }
    req.gatewayUser = verified;
    return verified;
  }

  const authHeader = req?.headers?.authorization || '';
  if (!authHeader || !/^Bearer\s+\S+/i.test(authHeader)) {
    sendJson(res, 401, { error: 'Autenticación requerida (Bearer o X-Relic-Gateway-Key)', code: 'INVALID_GATEWAY_AUTH' }, req);
    return null;
  }

  const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (EXTERNAL_KEY_PREFIX_RE.test(bearerToken)) {
    sendJson(res, 401, { error: 'Las credenciales externas no autentican el gateway.', code: 'INVALID_GATEWAY_AUTH' }, req);
    return null;
  }

  const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
  try {
    const resp = await fetchImpl(`${cpUrl}/api/auth/me`, {
      method: 'GET',
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      sendError(res, 401, 'Token inválido o expirado');
      return null;
    }
    const data = await resp.json();
    const user = {
      valid: true,
      userId: data?.user?.id || data?.id || '',
      role: String(data?.user?.role || data?.role || 'user').toLowerCase(),
      cloudAccess: Boolean(data?.user?.cloudAccess ?? data?.cloudAccess),
    };
    req.gatewayUser = user;
    return user;
  } catch (err) {
    console.warn('[SecurityGuard] Control Plane auth check failed:', err?.message || err);
    sendError(res, 503, 'Control Plane no disponible para verificar autenticación');
    return null;
  }
}
