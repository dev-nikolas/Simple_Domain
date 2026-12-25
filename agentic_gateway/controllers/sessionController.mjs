// Simple Domain — Session Controller
// Principio de Responsabilidad Única (SRP): Control de flujo, autenticación JWT y aislamiento por propietario.

import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { sendJson, sendError, sendNoContent } from '../views/jsonView.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';

const AUTH_CACHE_TTL_MS = 10_000;
const AUTH_VERIFY_TIMEOUT_MS = 2_500;
const MAX_SESSION_USER_CACHE = 1000;
const sessionUserCache = new Map();

function getInternalSecret() {
  return String(
    process.env.CONTROL_PLANE_INTERNAL_SECRET
    || process.env.CONTROL_PLANE_SECRET
    || config.CONTROL_PLANE_SERVICE_TOKEN
    || ''
  ).trim();
}

function lruSet(map, key, value, maxEntries = MAX_SESSION_USER_CACHE) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function getControlPlaneUrl() {
  return String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
}

export function clearSessionAuthCache() {
  sessionUserCache.clear();
}

export function clearSessionAuthCacheForUser(userId) {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    sessionUserCache.clear();
    return 0;
  }
  let deleted = 0;
  for (const [key, entry] of sessionUserCache.entries()) {
    if (String(entry?.user?.id || '') === cleanUserId) {
      sessionUserCache.delete(key);
      deleted += 1;
    }
  }
  return deleted;
}

export async function resolveSessionUser(req, res, { fetchImpl = globalThis.fetch } = {}) {
  const authHeader = String(req?.headers?.authorization || '').trim();
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    if (process.env.NODE_ENV !== 'production' && process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST === '1') {
      const fallbackId = req?.headers?.['x-user-id'] ? String(req.headers['x-user-id']).trim() : 'test_user';
      return { id: fallbackId || 'test_user', role: 'user' };
    }
    sendError(res, 401, 'Token de autorización requerido');
    return null;
  }

  const token = match[1];
  const cpUrl = getControlPlaneUrl();
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex').slice(0, 24);
  const cacheKey = `${cpUrl}:${tokenHash}`;
  const now = Date.now();
  const cached = sessionUserCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    sessionUserCache.delete(cacheKey);
    sessionUserCache.set(cacheKey, cached);
    return cached.user;
  }

  const internalSecret = getInternalSecret();
  const headers = {
    Authorization: `Bearer ${token}`,
    Connection: 'close',
    ...(internalSecret ? { 'X-Internal-Secret': internalSecret } : {}),
  };

  let resp = null;
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      resp = await fetchImpl(`${cpUrl}/api/auth/me`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(AUTH_VERIFY_TIMEOUT_MS),
      });
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      const isTimeoutOrReset = err?.name === 'TimeoutError' || err?.name === 'AbortError' || err?.cause?.code === 'ECONNRESET';
      if (attempt === 0 && isTimeoutOrReset) {
        continue;
      }
      break;
    }
  }

  try {
    if (lastErr || !resp) {
      throw lastErr || new Error('Sin respuesta de Control Plane');
    }
    if (!resp.ok) {
      try { await resp.body?.cancel?.(); } catch { /* ignore body cancel errors */ }
      // Solo 401/403 significan credenciales inválidas. 429 y otros códigos = fallo transitorio.
      if (resp.status === 401 || resp.status === 403) {
        sessionUserCache.delete(cacheKey);
        sendError(res, 401, 'Token inválido o expirado');
      } else if (resp.status === 429) {
        const retryAfter = resp.headers?.get?.('retry-after');
        if (retryAfter && typeof res.setHeader === 'function') {
          res.setHeader('Retry-After', String(retryAfter));
        }
        sendError(res, 429, 'Demasiadas solicitudes al verificar autenticación. Reintenta en unos segundos.');
      } else {
        sendError(res, 503, 'Control Plane no disponible para verificar autenticación');
      }
      return null;
    }
    const data = await resp.json();
    const userObj = data?.user || data || {};
    const userId = userObj?.id || userObj?.userId || userObj?.sub;
    if (!userId || !String(userId).trim()) {
      sendError(res, 401, 'Token sin identificador de usuario válido');
      return null;
    }
    const authUser = {
      id: String(userId).trim(),
      role: String(userObj.role || 'user').toLowerCase(),
      email: userObj.email || null,
    };
    lruSet(sessionUserCache, cacheKey, { user: authUser, expiresAt: now + AUTH_CACHE_TTL_MS }, MAX_SESSION_USER_CACHE);
    return authUser;
  } catch (err) {
    console.warn('[SessionController] Error verificando token en Control Plane:', err?.message || err);
    // Fallo de red/timeout NO debe invalidar sesión del cliente.
    sendError(res, 503, 'No se pudo verificar la autenticación con Control Plane (timeout/red)');
    return null;
  }
}

export async function handleListSessions(sessionStore, res, req = null) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const cacheKey = `gw:cache:sessions:list:${authUser.id}`;
  try {
    const { cacheGetJson, cacheSetJson } = await import('../services/responseCache.mjs');
    const cached = await cacheGetJson(cacheKey);
    if (cached) {
      if (typeof res.setHeader === 'function') res.setHeader('X-Cache', 'HIT');
      return sendJson(res, 200, cached, req);
    }
    const list = await sessionStore.list(authUser.id);
    await cacheSetJson(cacheKey, list, 15);
    if (typeof res.setHeader === 'function') res.setHeader('X-Cache', 'MISS');
    return sendJson(res, 200, list, req);
  } catch {
    const list = await sessionStore.list(authUser.id);
    if (typeof res.setHeader === 'function') res.setHeader('X-Cache', 'MISS');
    return sendJson(res, 200, list, req);
  }
}

async function invalidateSessionsListCache(userId) {
  try {
    const { cacheDel } = await import('../services/responseCache.mjs');
    await cacheDel(`gw:cache:sessions:list:${userId}`);
  } catch {
    // fail-open
  }
}

export async function handleCreateSession(sessionStore, req, res) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const payload = await parseJsonBody(req, res);
  if (!payload) return;
  const created = await sessionStore.create({ ...payload, ownerId: authUser.id });
  await invalidateSessionsListCache(authUser.id);
  return sendJson(res, 201, created);
}

export async function handleGetSession(sessionStore, sessionId, parsedUrl, res, req = null) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const limit = parsedUrl.searchParams.get('limit');
  const offset = parsedUrl.searchParams.get('offset');
  const s = await sessionStore.get(sessionId, authUser.id, limit, offset);
  if (!s) return sendError(res, 404, 'Sesión no encontrada');
  return sendJson(res, 200, s);
}

export async function handleUpdateSessionTitle(sessionStore, sessionId, req, res) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const payload = await parseJsonBody(req, res);
  if (!payload) return;
  if (!payload.title) return sendError(res, 400, 'Campo title requerido');
  const updated = typeof sessionStore.update === 'function'
    ? await sessionStore.update(sessionId, { title: payload.title }, authUser.id)
    : await sessionStore.updateTitle(sessionId, payload.title, authUser.id);
  if (!updated) return sendError(res, 404, 'Sesión no encontrada');
  await invalidateSessionsListCache(authUser.id);
  return sendJson(res, 200, updated);
}

export async function handleDeleteSession(sessionStore, slotPersistence, sessionId, res, req = null) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const deleted = await sessionStore.delete(sessionId, authUser.id);
  if (!deleted) return sendError(res, 404, 'Sesión no encontrada');
  if (slotPersistence) await slotPersistence.deleteSnapshot(sessionId);
  await invalidateSessionsListCache(authUser.id);
  return sendNoContent(res);
}

export async function handleSessionMessages(sessionStore, sessionId, req, res) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const payload = await parseJsonBody(req, res);
  if (!payload) return;
  if (Array.isArray(payload.messages)) {
    const updated = await sessionStore.syncSessionMessages(sessionId, payload.messages, authUser.id);
    if (!updated) return sendError(res, 404, 'Sesión no encontrada');
    await invalidateSessionsListCache(authUser.id);
    return sendJson(res, 200, updated);
  }
  if (payload.role && payload.content !== undefined) {
    const updated = await sessionStore.addMessage(sessionId, {
      role: payload.role,
      content: payload.content,
    }, authUser.id);
    if (!updated) return sendError(res, 404, 'Sesión no encontrada');
    await invalidateSessionsListCache(authUser.id);
    return sendJson(res, 201, updated);
  }
  return sendError(res, 400, 'Payload debe incluir messages[] o role y content');
}
