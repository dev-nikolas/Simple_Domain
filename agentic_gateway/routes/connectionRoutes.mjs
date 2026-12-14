// Simple Domain — Connection Routes
import {
  handleGetConnectionProfile,
  handlePutConnectionProfile,
  handleProbeConnection,
} from '../controllers/connectionController.mjs';

export async function handleConnectionRoutes({
  pathname,
  req,
  res,
  connectionService,
  fetchImpl,
}) {
  if (pathname === '/v1/connection/profile' && req.method === 'GET') {
    await handleGetConnectionProfile(req, res, connectionService);
    return true;
  }
  if (pathname === '/v1/connection/profile' && req.method === 'PUT') {
    await handlePutConnectionProfile(req, res, connectionService);
    return true;
  }
  if (pathname === '/v1/connection/probe' && req.method === 'POST') {
    await handleProbeConnection(req, res, connectionService, fetchImpl);
    return true;
  }
  return false;
}
