// Simple Domain — Session Controller
// Principio de Responsabilidad Única (SRP): Control de flujo, autenticación JWT y aislamiento por propietario.

import crypto from 'node:crypto';
import { config } from '../config.mjs';
import { sendJson, sendError, sendNoContent } from '../views/jsonView.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';

const AUTH_CACHE_TTL_MS = 10_000;
const sessionUserCache = new Map();

function getControlPlaneUrl() {
  return String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
}

export function clearSessionAuthCache() {
  sessionUserCache.clear();
}

export async function resolveSessionUser(req, res) {
  const authHeader = String(req?.headers?.authorization || '').trim();
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    if (process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST === '1') {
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
    return cached.user;
  }

  try {
    const resp = await fetch(`${cpUrl}/api/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      sendError(res, 401, 'Token inválido o expirado');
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
    if (sessionUserCache.size > 1000) sessionUserCache.clear();
    sessionUserCache.set(cacheKey, { user: authUser, expiresAt: now + AUTH_CACHE_TTL_MS });
    return authUser;
  } catch (err) {
    console.warn('[SessionController] Error verificando token en Control Plane:', err?.message || err);
    sendError(res, 401, 'No se pudo verificar la autenticación con Control Plane');
    return null;
  }
}

export async function handleListSessions(sessionStore, res, req = null) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const list = await sessionStore.list(authUser.id);
  return sendJson(res, 200, list);
}

export async function handleCreateSession(sessionStore, req, res) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const payload = await parseJsonBody(req, res);
  if (!payload) return;
  const created = await sessionStore.create({ ...payload, ownerId: authUser.id });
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
  return sendJson(res, 200, updated);
}

export async function handleDeleteSession(sessionStore, slotPersistence, sessionId, res, req = null) {
  const authUser = await resolveSessionUser(req, res);
  if (!authUser) return;
  const deleted = await sessionStore.delete(sessionId, authUser.id);
  if (!deleted) return sendError(res, 404, 'Sesión no encontrada');
  if (slotPersistence) await slotPersistence.deleteSnapshot(sessionId);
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
    return sendJson(res, 200, updated);
  }
  if (payload.role && payload.content !== undefined) {
    const updated = await sessionStore.addMessage(sessionId, {
      role: payload.role,
      content: payload.content,
    }, authUser.id);
    if (!updated) return sendError(res, 404, 'Sesión no encontrada');
    return sendJson(res, 201, updated);
  }
  return sendError(res, 400, 'Payload debe incluir messages[] o role y content');
}
