// Simple Domain — Connection Routes
import {
  handleGetConnectionProfile,
  handlePutConnectionProfile,
  handleProbeConnection,
  handleListLocalByok,
  handleCreateLocalByok,
  handleDeleteLocalByok,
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
  if (pathname === '/v1/local/external-credentials' && req.method === 'GET') {
    await handleListLocalByok(req, res);
    return true;
  }
  if (pathname === '/v1/local/external-credentials' && req.method === 'POST') {
    await handleCreateLocalByok(req, res);
    return true;
  }
  if (pathname.startsWith('/v1/local/external-credentials/') && req.method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/v1/local/external-credentials/'.length));
    await handleDeleteLocalByok(req, res, id);
    return true;
  }
  return false;
}
