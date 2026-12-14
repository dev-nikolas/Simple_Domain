// Simple Domain — Connection Controller (Local Network / VPS + SSH)
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { authenticateGatewayRequest } from '../middleware/securityGuard.mjs';
import { defaultConnectionProfileService } from '../services/connection/connectionProfileService.mjs';

export async function handleGetConnectionProfile(req, res, service = defaultConnectionProfileService) {
  const user = await authenticateGatewayRequest(req, res);
  if (!user) return;
  sendJson(res, 200, service.getSanitizedProfile(), req);
}

export async function handlePutConnectionProfile(req, res, service = defaultConnectionProfileService) {
  const user = await authenticateGatewayRequest(req, res);
  if (!user) return;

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
