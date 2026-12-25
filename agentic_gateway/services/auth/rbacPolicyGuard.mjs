// Simple Domain — RBAC Policy Guard (modelos y categorías de herramientas: read|write|shell|network)
import { config } from '../../config.mjs';

const CACHE_TTL_MS = 15_000;
const PRIVILEGED_CATEGORIES = new Set(['write', 'shell', 'network']);
const policyCache = new Map(); // cacheKey -> { result, expiresAt }

export async function clearRbacPolicyCache(userId = null, { redisClient = null } = {}) {
  if (!userId) {
    policyCache.clear();
    return 0;
  }
  const prefix = `rbac:${userId}:`;
  let deleted = 0;
  for (const key of policyCache.keys()) {
    if (key.startsWith(prefix)) {
      policyCache.delete(key);
      deleted += 1;
    }
  }
  if (redisClient && typeof redisClient.scan === 'function' && typeof redisClient.del === 'function') {
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
        cursor = String(nextCursor);
        if (Array.isArray(keys) && keys.length > 0) {
          await redisClient.del(...keys);
          deleted += keys.length;
        }
      } while (cursor !== '0');
    } catch (err) {
      console.warn('[RbacPolicyGuard] Redis delete failed:', err?.message || err);
    }
  }
  return deleted;
}

export async function evaluateRbacAccess({
  userId = '',
  userRole = 'user',
  modelId = null,
  toolName = null,
  toolCategory = null,
  fetchImpl = globalThis.fetch,
  redisClient = null,
  controlPlaneUrl = null,
  internalSecret = null,
} = {}) {
  const cleanUserId = String(userId || '').trim();
  const cleanCat = toolCategory ? String(toolCategory).trim().toLowerCase() : '';
  const cleanModel = modelId ? String(modelId).trim() : '';

  if (!cleanUserId) {
    if (PRIVILEGED_CATEGORIES.has(cleanCat) && String(userRole).toLowerCase() !== 'admin') {
      return {
        allowed: false,
        status: 403,
        code: 'RBAC_TOOL_DENIED',
        error: `Categoría '${cleanCat}' denegada por defecto.`,
      };
    }
    return { allowed: true };
  }

  const cacheKey = `rbac:${cleanUserId}:${cleanModel}:${cleanCat}`;
  const now = Date.now();
  const mem = policyCache.get(cacheKey);
  if (mem && now < mem.expiresAt) {
    return mem.result;
  }

  if (redisClient) {
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        policyCache.set(cacheKey, { result: parsed, expiresAt: now + CACHE_TTL_MS });
        return parsed;
      }
    } catch (err) {
      console.warn('[RbacPolicyGuard] Redis read failed:', err?.message || err);
    }
  }

  const cpUrl = String(controlPlaneUrl || process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
  const secret = String(internalSecret || process.env.CONTROL_PLANE_INTERNAL_SECRET || process.env.CONTROL_PLANE_SECRET || config.CONTROL_PLANE_SERVICE_TOKEN || '').trim();
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('CONTROL_PLANE_INTERNAL_SECRET requerido en producción (sin fallback inseguro).');
  }

  try {
    const res = await fetchImpl(`${cpUrl}/api/internal/rbac/evaluate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': secret,
      },
      body: JSON.stringify({
        userId: cleanUserId,
        modelId: cleanModel || null,
        toolName: toolName || null,
        toolCategory: cleanCat || null,
      }),
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      return fallbackPolicyDecision(userRole, cleanCat, `Control Plane HTTP ${res.status}`);
    }

    const data = await res.json();
    const outcome = data?.allowed
      ? { allowed: true, role: data.role || userRole }
      : {
          allowed: false,
          status: 403,
          code: data?.code || (cleanCat ? 'RBAC_TOOL_DENIED' : 'RBAC_MODEL_DENIED'),
          error: data?.reason || 'Acceso denegado por política RBAC.',
        };

    if (policyCache.size > 1000) policyCache.clear();
    policyCache.set(cacheKey, { result: outcome, expiresAt: now + CACHE_TTL_MS });
    if (redisClient) {
      try {
        await redisClient.set(cacheKey, JSON.stringify(outcome), 'EX', 15);
      } catch (err) {
        console.warn('[RbacPolicyGuard] Redis write failed:', err?.message || err);
      }
    }
    return outcome;
  } catch (err) {
    console.warn('[RbacPolicyGuard] Evaluate request failed:', err?.message || err);
    return fallbackPolicyDecision(userRole, cleanCat, err?.message || 'Control Plane unreachable');
  }
}

function fallbackPolicyDecision(userRole, cleanCat, reason) {
  if (String(userRole).toLowerCase() === 'admin') {
    return { allowed: true };
  }
  if (PRIVILEGED_CATEGORIES.has(cleanCat)) {
    return {
      allowed: false,
      status: 403,
      code: 'RBAC_TOOL_DENIED',
      error: `Categoría '${cleanCat}' bloqueada (fail-closed: ${reason}).`,
    };
  }
  return { allowed: true };
}
