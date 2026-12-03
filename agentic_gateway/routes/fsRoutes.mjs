// Simple Domain — Rutas del Explorador Web RELIC (/v1/fs/browse, /v1/fs/mkdir)

import { sendError, sendJson } from '../views/jsonView.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { resolveSessionUser } from '../controllers/sessionController.mjs';
import { relicFileExplorer } from '../services/fs/RelicFileExplorerService.mjs';

function sendFsError(res, err, req) {
  const status = err?.statusCode || 500;
  const message = err?.message || 'Error en el explorador de archivos.';
  if (err?.code) {
    return sendJson(res, status, { error: message, code: err.code }, req);
  }
  return sendError(res, status, message, req);
}

export async function handleFsRoutes({ pathname, parsedUrl, req, res }) {
  if (pathname === '/v1/fs/browse' && req.method === 'GET') {
    const authUser = await resolveSessionUser(req, res);
    if (!authUser) return true;

    const requestedPath = parsedUrl?.searchParams?.get('path') || '';
    try {
      const result = await relicFileExplorer.browse({ user: authUser, requestedPath });
      sendJson(res, 200, { ok: true, ...result }, req);
    } catch (err) {
      sendFsError(res, err, req);
    }
    return true;
  }

  if (pathname === '/v1/fs/mkdir' && req.method === 'POST') {
    const authUser = await resolveSessionUser(req, res);
    if (!authUser) return true;

    await parseJsonBody(req, res, 16 * 1024, async (body) => {
      if (!body || typeof body !== 'object') return;
      try {
        const created = await relicFileExplorer.createFolder({
          user: authUser,
          parentPath: body.parentPath ?? body.path ?? '',
          name: body.name ?? '',
        });
        sendJson(res, 200, { ok: true, ...created }, req);
      } catch (err) {
        sendFsError(res, err, req);
      }
    });
    return true;
  }

  return false;
}
