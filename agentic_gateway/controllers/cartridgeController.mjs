// Simple Domain — Cartridge Controller (REST I/O para Cartuchos Universales de Tema)
import crypto from 'node:crypto';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { MAX_INGEST_BYTES } from '../services/cartridges/cartridgeService.mjs';
import { cacheGetJson, cacheSetJson } from '../services/responseCache.mjs';

export async function handleListCartridges(cartridgeService, res, req = null) {
  const cacheKey = 'gw:cache:cartridges:list';
  try {
    const cached = await cacheGetJson(cacheKey);
    if (cached) {
      if (typeof res.setHeader === 'function') res.setHeader('X-Cache', 'HIT');
      return sendJson(res, 200, cached, req);
    }
    const cartridges = await cartridgeService.listCartridges();
    const payload = { cartridges };
    await cacheSetJson(cacheKey, payload, 60);
    if (typeof res.setHeader === 'function') res.setHeader('X-Cache', 'MISS');
    return sendJson(res, 200, payload, req);
  } catch (err) {
    return sendError(res, err.httpStatus || 500, err.message, req);
  }
}

export function handleCreateCartridge(cartridgeService, req, res) {
  return parseJsonBody(req, res, 64 * 1024, async (body) => {
    if (!body) return;
    try {
      const cartridge = await cartridgeService.createCartridge(body);
      sendJson(res, 201, { cartridge }, req);
    } catch (err) {
      sendJson(res, err.httpStatus || 400, {
        error: err.actionable || { code: err.code || 'ERR_CARTRIDGE_CREATE', message: err.message },
      }, req);
    }
  });
}

export function handleDeleteCartridge(cartridgeService, id, res) {
  return cartridgeService
    .deleteCartridge(id)
    .then((out) => sendJson(res, 200, out))
    .catch((err) => sendError(res, err.httpStatus || 400, err.message));
}

export function handleIngestCartridge(cartridgeService, id, req, res) {
  return parseJsonBody(req, res, MAX_INGEST_BYTES, async (body) => {
    if (!body) return;
    try {
      const result = await cartridgeService.ingestDocument(id, body);
      sendJson(res, 200, result, req);
    } catch (err) {
      sendJson(res, err.httpStatus || 400, {
        error: err.actionable || { code: err.code || 'ERR_CARTRIDGE_INGEST', message: err.message },
      }, req);
    }
  });
}
