// Simple Domain — Setup Controller
import { config } from '../config.mjs';
import { sendJson, sendError } from '../views/jsonView.mjs';
import { requireAdminRole } from './modelsController.mjs';
import { runSetupPreflight } from '../services/setup/preflightService.mjs';
import { getRedisClient } from '../middleware/securityGuard.mjs';

async function isFirstRunPending(fetchImpl = globalThis.fetch) {
  const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
  try {
    const res = await fetchImpl(`${cpUrl}/api/setup/status`, {
      method: 'GET',
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.requiresSetup);
  } catch (err) {
    console.warn('[SetupController] Could not query /api/setup/status:', err?.message || err);
    return false;
  }
}

export async function handleGetSetupPreflight({
  req,
  res,
  activeModelsService,
  activeRuntimeManager,
  fetchImpl = globalThis.fetch,
}) {
  const firstRun = await isFirstRunPending(fetchImpl);
  if (!firstRun) {
    const isAdmin = await requireAdminRole(req, res);
    if (!isAdmin) return;
  }

  try {
    const report = await runSetupPreflight({
      activeModelsService,
      activeRuntimeManager,
      fetchImpl,
      getRedisClientFn: getRedisClient,
    });
    sendJson(res, 200, report, req);
  } catch (err) {
    console.error('[SetupController] Preflight failed:', err?.message || err);
    sendError(res, 500, 'Error al ejecutar preflight de infraestructura');
  }
}
