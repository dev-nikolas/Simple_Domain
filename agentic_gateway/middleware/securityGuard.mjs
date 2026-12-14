// Simple Domain — Security Guard Middleware (Rate Limiting, Concurrent SSE Streams & Heartbeat)
// Usa ioredis cuando REDIS_URL está configurado y disponible; si no, cae de forma segura a memoria local.

import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { createGatewayHeartbeat } from '../services/gatewayHeartbeat.mjs';
import { extractGatewayKey, verifyGatewayKey } from '../services/auth/gatewayKeyVerifier.mjs';

const rateLimitMemory = new Map(); // key -> { count, resetAt }
const streamSlotsMemory = new Map(); // userKey -> count
let totalActiveStreams = 0;

let redisClient = null;
let redisInitAttempted = false;
let redisAvailable = false;

export async function getRedisClient() {
  const redisUrl = String(process.env.REDIS_URL || config.REDIS_URL || '').trim();
  if (!redisUrl) return null;
  if (redisClient && redisAvailable) return redisClient;
  if (redisInitAttempted && !redisAvailable) return null;

  redisInitAttempted = true;
  try {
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
      console.warn('[SecurityGuard] Redis error (usando fallback en memoria):', err?.message || err);
    });
    client.on('ready', () => {
      redisAvailable = true;
    });
    await client.connect();
    redisClient = client;
    redisAvailable = true;
    return redisClient;
  } catch (err) {
    redisAvailable = false;
    console.warn('[SecurityGuard] ioredis no disponible o inaccesible, usando memoria:', err?.message || err);
    return null;
  }
}

export function extractClientKey(req) {
  const explicitUser = req?.headers?.['x-user-id'];
  if (explicitUser && String(explicitUser).trim()) {
    return `u:${String(explicitUser).trim()}`;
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
  const forwarded = req?.headers?.['x-forwarded-for'];
  const ip = forwarded
    ? String(forwarded).split(',')[0].trim()
    : req?.socket?.remoteAddress || req?.connection?.remoteAddress || 'local';
  return `ip:${ip}`;
}

function checkRateLimitInMemory(key, limit, windowSec) {
  const now = Date.now();
  if (rateLimitMemory.size > 5000) {
    for (const [k, v] of rateLimitMemory.entries()) {
      if (now >= v.resetAt) rateLimitMemory.delete(k);
    }
  }
  let entry = rateLimitMemory.get(key);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + windowSec * 1000 };
    rateLimitMemory.set(key, entry);
  }
  entry.count += 1;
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

  if (client) {
    try {
      const next = await client.incr(redisKey);
      await client.expire(redisKey, 300);
      if (next > limit) {
        await client.decr(redisKey);
        return { allowed: false, active: limit, limit };
      }
      totalActiveStreams += 1;
      return { allowed: true, active: next, limit };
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

  if (client) {
    try {
      const val = await client.decr(redisKey);
      if (val <= 0) await client.del(redisKey);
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

export function resetSecurityGuardState() {
  rateLimitMemory.clear();
  streamSlotsMemory.clear();
  totalActiveStreams = 0;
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
