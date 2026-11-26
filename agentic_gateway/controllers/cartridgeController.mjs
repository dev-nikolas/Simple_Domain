// Simple Domain — Cartridge Controller (REST I/O para Cartuchos Universales de Tema)
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { MAX_INGEST_BYTES } from '../services/cartridges/cartridgeService.mjs';

export function handleListCartridges(cartridgeService, res) {
  return cartridgeService
    .listCartridges()
    .then((cartridges) => sendJson(res, 200, { cartridges }))
    .catch((err) => sendError(res, err.httpStatus || 500, err.message));
}

export function handleCreateCartridge(cartridgeService, req, res) {
  return parseJsonBody(req, res, 64 * 1024, async (body) => {
    if (!body) return;
    try {
      const cartridge = await cartridgeService.createCartridge(body);
      sendJson(res, 201, { cartridge });
    } catch (err) {
      sendJson(res, err.httpStatus || 400, {
        error: err.actionable || { code: err.code || 'ERR_CARTRIDGE_CREATE', message: err.message },
      });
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
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, err.httpStatus || 400, {
        error: err.actionable || { code: err.code || 'ERR_CARTRIDGE_INGEST', message: err.message },
      });
    }
  });
}
