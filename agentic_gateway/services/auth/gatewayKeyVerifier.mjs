// Simple Domain — Gateway API Key Verifier (rlk_gw_*)
// Aislamiento estricto: jamás reenviar rlk_gw_* a proveedores externos (Cloud/HF/BYOK).
import crypto from 'node:crypto';
import { config } from '../../config.mjs';

const GW_PREFIX = 'rlk_gw_';
const CACHE_TTL_MS = 30_000;
const memoryCache = new Map(); // sha256 -> { result, expiresAt }

export function extractGatewayKey(req) {
  const explicit = req?.headers?.['x-relic-gateway-key'];
  if (explicit && String(explicit).trim().startsWith(GW_PREFIX)) {
    return String(explicit).trim();
  }
  const auth = req?.headers?.authorization || '';
  const match = String(auth).match(/^Bearer\s+(rlk_gw_\S+)$/i);
  return match ? match[1].trim() : null;
}

export function sanitizeOutboundHeaders(headers = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(headers || {})) {
    const lower = k.toLowerCase();
    if (lower === 'x-relic-gateway-key') continue;
    if (lower === 'authorization' && typeof v === 'string' && /^Bearer\s+rlk_gw_/i.test(v.trim())) {
      continue;
    }
    clean[k] = v;
  }
  return clean;
}

export function clearGatewayKeyCache() {
  memoryCache.clear();
}

export async function clearGatewayKeyCacheForUser(userId, { redisClient = null } = {}) {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    memoryCache.clear();
    return 0;
  }
  const matchedKeys = [];
  for (const [cacheKey, entry] of memoryCache.entries()) {
    const entryUserId = entry?.result?.userId || entry?.result?.user?.id || '';
    if (String(entryUserId) === cleanUserId) {
      memoryCache.delete(cacheKey);
      matchedKeys.push(cacheKey);
    }
  }
  if (redisClient && matchedKeys.length > 0 && typeof redisClient.del === 'function') {
    try {
      await redisClient.del(...matchedKeys);
    } catch (err) {
      console.warn('[GatewayKeyVerifier] Redis cache delete failed:', err?.message || err);
    }
  }
  return matchedKeys.length;
}

export async function verifyGatewayKey(rawKey, {
  fetchImpl = globalThis.fetch,
  redisClient = null,
  controlPlaneUrl = null,
  internalSecret = null,
} = {}) {
  if (!rawKey || !String(rawKey).startsWith(GW_PREFIX)) {
    return { valid: false };
  }

  const keyHash = crypto.createHash('sha256').update(String(rawKey)).digest('hex');
  const cacheKey = `gwverify:${keyHash}`;
  const now = Date.now();

  const mem = memoryCache.get(cacheKey);
  if (mem && now < mem.expiresAt) {
    return mem.result;
  }

  if (redisClient) {
    try {
      const cachedJson = await redisClient.get(cacheKey);
      if (cachedJson) {
        const parsed = JSON.parse(cachedJson);
        memoryCache.set(cacheKey, { result: parsed, expiresAt: now + CACHE_TTL_MS });
        return parsed;
      }
    } catch (err) {
      console.warn('[GatewayKeyVerifier] Redis cache read failed:', err?.message || err);
    }
  }

  const cpUrl = String(controlPlaneUrl || process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
  const secret = String(internalSecret || process.env.CONTROL_PLANE_INTERNAL_SECRET || process.env.CONTROL_PLANE_SECRET || config.CONTROL_PLANE_SERVICE_TOKEN || '').trim();
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('CONTROL_PLANE_INTERNAL_SECRET requerido en producción (sin fallback inseguro).');
  }

  try {
    const res = await fetchImpl(`${cpUrl}/api/internal/gateway-keys/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': secret,
      },
      body: JSON.stringify({ key: rawKey }),
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      return { valid: false, status: res.status };
    }

    const result = await res.json();
    if (result?.valid) {
      if (memoryCache.size > 1000) memoryCache.clear();
      memoryCache.set(cacheKey, { result, expiresAt: now + CACHE_TTL_MS });
      if (redisClient) {
        try {
          await redisClient.set(cacheKey, JSON.stringify(result), 'EX', 30);
        } catch (err) {
          console.warn('[GatewayKeyVerifier] Redis cache write failed:', err?.message || err);
        }
      }
    } else {
      memoryCache.delete(cacheKey);
    }
    return result;
  } catch (err) {
    console.warn('[GatewayKeyVerifier] Verify request failed:', err?.message || err);
    return { valid: false, error: err?.message || 'Control Plane unreachable' };
  }
}
