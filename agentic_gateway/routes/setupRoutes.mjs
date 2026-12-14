// Simple Domain — Setup Routes
import { handleGetSetupPreflight } from '../controllers/setupController.mjs';

export async function handleSetupRoutes({
  pathname,
  req,
  res,
  activeModelsService,
  activeRuntimeManager,
  fetchImpl,
}) {
  if (pathname === '/v1/setup/preflight' && req.method === 'GET') {
    await handleGetSetupPreflight({
      req,
      res,
      activeModelsService,
      activeRuntimeManager,
      fetchImpl,
    });
    return true;
  }
  return false;
}
