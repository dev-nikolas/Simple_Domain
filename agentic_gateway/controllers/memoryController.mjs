// Simple Domain — Memory Controller
// Principio de Responsabilidad Única (SRP): Control de flujo, auth y aislamiento por userId para memoria episódica.

import fs from 'node:fs/promises';
import path from 'node:path';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { resolveSessionUser } from './sessionController.mjs';
import { authenticateGatewayRequest } from '../middleware/securityGuard.mjs';
import { extractGatewayKey } from '../services/auth/gatewayKeyVerifier.mjs';

const fallbackOwners = new Map();

async function ensureMemoryUser(req, res) {
  if (req?.gatewayUser?.valid) {
    const userId = String(req.gatewayUser.userId || '').trim();
    if (!userId) {
      sendError(res, 401, 'Token sin identificador de usuario válido');
      return null;
    }
    return {
      id: userId,
      role: String(req.gatewayUser.role || 'user').toLowerCase(),
    };
  }
  if (extractGatewayKey(req) || req?.headers?.['x-relic-gateway-key']) {
    const gwUser = await authenticateGatewayRequest(req, res);
    if (!gwUser) return null;
    if (!gwUser.userId) {
      sendError(res, 401, 'Credencial sin identificador de usuario válido');
      return null;
    }
    return {
      id: String(gwUser.userId).trim(),
      role: String(gwUser.role || 'user').toLowerCase(),
    };
  }
  return await resolveSessionUser(req, res);
}

function getEntryOwner(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.userId) return String(entry.userId);
  if (entry.ownerId) return String(entry.ownerId);
  return fallbackOwners.get(entry.id) || null;
}

async function persistMemoryStoreIfPossible(relicMemoryStore) {
  if (!relicMemoryStore?.filePath || !Array.isArray(relicMemoryStore.memories)) return;
  const dir = path.dirname(relicMemoryStore.filePath);
  await fs.mkdir(dir, { recursive: true });
  const tempPath = `${relicMemoryStore.filePath}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(relicMemoryStore.memories, null, 2), 'utf-8');
  await fs.rename(tempPath, relicMemoryStore.filePath);
}

export async function handleListMemories(relicMemoryStore, res, req = null) {
  const authUser = await ensureMemoryUser(req, res);
  if (!authUser) return;
  const all = await relicMemoryStore.getAll(authUser.id);
  const list = Array.isArray(all) ? all : [];
  const visible = authUser.role === 'admin'
    ? list
    : list.filter((entry) => getEntryOwner(entry) === authUser.id);
  return sendJson(res, 200, visible, req);
}

export async function handleCreateMemory(relicMemoryStore, req, res) {
  const authUser = await ensureMemoryUser(req, res);
  if (!authUser) return;
  const payload = await parseJsonBody(req, res);
  if (!payload) return;
  if (!payload.topic || !payload.conclusion) {
    return sendError(res, 400, 'Campos topic y conclusion requeridos');
  }
  try {
    const created = await relicMemoryStore.add(payload.topic, payload.conclusion, authUser.id);
    if (created && typeof created === 'object') {
      if (!created.userId) {
        created.userId = authUser.id;
        await persistMemoryStoreIfPossible(relicMemoryStore);
      }
      if (created.id) {
        fallbackOwners.set(created.id, authUser.id);
      }
    }
    return sendJson(res, 201, created, req);
  } catch (err) {
    return sendError(res, 500, `Error guardando memoria: ${err.message}`);
  }
}

export async function handleDeleteMemory(relicMemoryStore, memId, res, req = null) {
  const authUser = await ensureMemoryUser(req, res);
  if (!authUser) return;
  try {
    const all = await relicMemoryStore.getAll(authUser.id);
    const list = Array.isArray(all) ? all : [];
    const target = list.find((m) => m && m.id === memId);
    if (!target) return sendError(res, 404, 'Memoria no encontrada');
    const ownerId = getEntryOwner(target);
    if (authUser.role !== 'admin' && ownerId !== authUser.id) {
      return sendError(res, 404, 'Memoria no encontrada');
    }
    const deleted = await relicMemoryStore.delete(memId, authUser.id);
    if (!deleted) return sendError(res, 404, 'Memoria no encontrada');
    fallbackOwners.delete(memId);
    return sendJson(res, 200, { success: true, deleted }, req);
  } catch (err) {
    return sendError(res, 500, `Error eliminando memoria: ${err.message}`);
  }
}
