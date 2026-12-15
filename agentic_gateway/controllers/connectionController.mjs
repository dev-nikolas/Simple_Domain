// Simple Domain — Connection Controller (Local Network / VPS + SSH)
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { authenticateGatewayRequest } from '../middleware/securityGuard.mjs';
import { requireAdminRole } from './modelsController.mjs';
import { defaultConnectionProfileService } from '../services/connection/connectionProfileService.mjs';
import { detectRequestTopology } from '../services/connection/requestTopologyDetector.mjs';
import { defaultLocalByokStore } from '../services/providers/localByokStore.mjs';

function ensureLocalLoopback(req, res) {
  const topo = detectRequestTopology(req);
  if (topo.topology !== 'local_loopback') {
    sendError(res, 403, 'Credenciales locales solo disponibles en instancia local.');
    return false;
  }
  return true;
}

export async function handleListLocalByok(req, res, store = defaultLocalByokStore) {
  if (!ensureLocalLoopback(req, res)) return;
  sendJson(res, 200, { credentials: store.listPublic() }, req);
}

export async function handleCreateLocalByok(req, res, store = defaultLocalByokStore) {
  if (!ensureLocalLoopback(req, res)) return;
  await parseJsonBody(req, res, 32 * 1024, async (body) => {
    const result = store.create(body);
    if (!result.ok) return sendError(res, result.status || 400, result.error);
    return sendJson(res, 201, result.item, req);
  });
}

export async function handleDeleteLocalByok(req, res, id, store = defaultLocalByokStore) {
  if (!ensureLocalLoopback(req, res)) return;
  if (!store.remove(id)) return sendError(res, 404, 'Credencial local no encontrada.');
  return sendJson(res, 200, { deleted: true, id }, req);
}

export async function handleGetConnectionProfile(req, res, service = defaultConnectionProfileService) {
  const user = await authenticateGatewayRequest(req, res);
  if (!user) return;
  const profile = typeof service.getEffectiveProfile === 'function'
    ? service.getEffectiveProfile(req)
    : service.getSanitizedProfile();
  sendJson(res, 200, {
    ...profile,
    callerRole: user.role || 'user',
    canManageHost: String(user.role || '').toLowerCase() === 'admin',
  }, req);
}

export async function handlePutConnectionProfile(req, res, service = defaultConnectionProfileService) {
  const isAdmin = await requireAdminRole(req, res);
  if (!isAdmin) return;

  await parseJsonBody(req, res, 32 * 1024, async (body) => {
    const result = service.updateProfile(body);
    if (!result.ok) {
      return sendError(res, result.status || 400, result.error);
    }
    return sendJson(res, 200, result.profile, req);
  });
}

export async function handleProbeConnection(req, res, service = defaultConnectionProfileService, fetchImpl = globalThis.fetch) {
  const user = await authenticateGatewayRequest(req, res);
  if (!user) return;

  const result = await service.probe({ fetchImpl });
  sendJson(res, 200, result, req);
}
