// Simple Domain — Rutas de Modelos RELIC (/v1/models/*)

import { sendJson, sendError } from '../views/jsonView.mjs';
import { discoverModelsForHardware } from '../services/models/modelDiscoverer.mjs';
import { resolveSessionUser } from '../controllers/sessionController.mjs';
import { authenticateGatewayRequest } from '../middleware/securityGuard.mjs';
import { extractGatewayKey } from '../services/auth/gatewayKeyVerifier.mjs';
import {
  handleGetModelsOverview,
  handleBrowseModels,
  handleAnalyzeModelTarget,
  handleStartModelDownload,
  handleStartModelConversion,
  handleActivateModel,
  handleWarmupModel,
  handleGetModelJob,
  handleCancelModelJob,
  handleDeleteInstalledModel,
  handleDeleteModelSource,
  handleDeleteStaging,
  handleStreamModelJob,
  handleGetModelSettings,
  handleUpdateModelSettings,
  handleInspectHfModel,
  handleRunBenchmark,
  handleGetHfConfig,
  handleUpdateHfConfig,
  handleClearHfConfig,
  handleGetResourceConfig,
  handleUpdateResourceConfig,
  requireAdminRole,
} from '../controllers/modelsController.mjs';

async function ensureAuthenticatedUser(req, res) {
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

async function ensureAdmin(req, res) {
  if (req?.gatewayUser?.valid) {
    if (String(req.gatewayUser.role || '').toLowerCase() !== 'admin') {
      sendError(res, 403, 'Acceso denegado: se requiere rol admin');
      return false;
    }
    return true;
  }
  if (extractGatewayKey(req) || req?.headers?.['x-relic-gateway-key']) {
    const gwUser = await authenticateGatewayRequest(req, res);
    if (!gwUser) return false;
    if (String(gwUser.role || '').toLowerCase() !== 'admin') {
      sendError(res, 403, 'Acceso denegado: se requiere rol admin');
      return false;
    }
    return true;
  }
  return await requireAdminRole(req, res);
}

export async function handleModelsRoutes({ pathname, parsedUrl, req, res, activeModelsService }) {
  if (pathname === '/v1/system/benchmark' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleRunBenchmark(activeModelsService, res);
    }
    return true;
  }
  if (pathname === '/v1/models/discover' && req.method === 'GET') {
    const task = parsedUrl.searchParams.get('task') || 'all';
    const q = parsedUrl.searchParams.get('q') || '';
    const result = await discoverModelsForHardware({ task, query: q });
    sendJson(res, 200, result);
    return true;
  }
  if (pathname === '/v1/models/hf-config' && req.method === 'GET') {
    if (await ensureAdmin(req, res)) {
      await handleGetHfConfig(res);
    }
    return true;
  }
  if (pathname === '/v1/models/hf-config' && req.method === 'PUT') {
    if (await ensureAdmin(req, res)) {
      await handleUpdateHfConfig(req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/hf-config' && req.method === 'DELETE') {
    if (await ensureAdmin(req, res)) {
      await handleClearHfConfig(res);
    }
    return true;
  }

  if (pathname === '/v1/models/resource-config' && req.method === 'GET') {
    if (await ensureAdmin(req, res)) {
      await handleGetResourceConfig(activeModelsService, res);
    }
    return true;
  }
  if (pathname === '/v1/models/resource-config' && req.method === 'PUT') {
    if (await ensureAdmin(req, res)) {
      await handleUpdateResourceConfig(req, res);
    }
    return true;
  }
  if (pathname === '/v1/models' && req.method === 'GET') {
    await handleGetModelsOverview(activeModelsService, res, req);
    return true;
  }
  if (pathname === '/v1/models/browse' && req.method === 'GET') {
    if (await ensureAdmin(req, res)) {
      await handleBrowseModels(activeModelsService, parsedUrl, res);
    }
    return true;
  }
  if (pathname === '/v1/models/analyze' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleAnalyzeModelTarget(activeModelsService, req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/download' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleStartModelDownload(activeModelsService, req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/inspect-hf' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleInspectHfModel(req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/convert' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleStartModelConversion(activeModelsService, req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/activate' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleActivateModel(activeModelsService, req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/warmup' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleWarmupModel(activeModelsService, res);
    }
    return true;
  }

  const jobStreamMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)\/stream$/);
  if (jobStreamMatch && req.method === 'GET') {
    if (await ensureAuthenticatedUser(req, res)) {
      await handleStreamModelJob(activeModelsService, jobStreamMatch[1], req, res);
    }
    return true;
  }

  const jobCancelMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)\/cancel$/);
  if (jobCancelMatch && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleCancelModelJob(activeModelsService, jobCancelMatch[1], res);
    }
    return true;
  }

  const jobMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)$/);
  if (jobMatch && req.method === 'GET') {
    if (await ensureAuthenticatedUser(req, res)) {
      await handleGetModelJob(activeModelsService, jobMatch[1], res);
    }
    return true;
  }

  const modelSourceDelMatch = pathname.match(/^\/v1\/models\/([^/]+)\/source$/);
  if (modelSourceDelMatch && req.method === 'DELETE') {
    if (await ensureAdmin(req, res)) {
      await handleDeleteModelSource(activeModelsService, modelSourceDelMatch[1], res);
    }
    return true;
  }

  const stagingDelMatch = pathname.match(/^\/v1\/models\/staging\/([^/]+)$/);
  if (stagingDelMatch && req.method === 'DELETE') {
    if (await ensureAdmin(req, res)) {
      await handleDeleteStaging(activeModelsService, stagingDelMatch[1], res);
    }
    return true;
  }

  const modelDelMatch = pathname.match(/^\/v1\/models\/(.+)$/);
  if (modelDelMatch && req.method === 'DELETE') {
    if (await ensureAdmin(req, res)) {
      await handleDeleteInstalledModel(activeModelsService, modelDelMatch[1], res);
    }
    return true;
  }

  const modelSettingsMatch = pathname.match(/^\/v1\/models\/([^/]+)\/settings$/);
  if (modelSettingsMatch && req.method === 'GET') {
    if (await ensureAdmin(req, res)) {
      await handleGetModelSettings(activeModelsService, modelSettingsMatch[1], res);
    }
    return true;
  }
  if (modelSettingsMatch && req.method === 'PUT') {
    if (await ensureAdmin(req, res)) {
      await handleUpdateModelSettings(activeModelsService, modelSettingsMatch[1], req, res);
    }
    return true;
  }

  return false;
}
