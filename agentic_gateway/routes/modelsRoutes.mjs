// Simple Domain — Rutas de Modelos RELIC (/v1/models/*)

import { sendJson } from '../views/jsonView.mjs';
import { discoverModelsForHardware } from '../services/models/modelDiscoverer.mjs';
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

export async function handleModelsRoutes({ pathname, parsedUrl, req, res, activeModelsService }) {
  if (pathname === '/v1/system/benchmark' && req.method === 'POST') {
    await handleRunBenchmark(activeModelsService, res);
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
    if (await requireAdminRole(req, res)) {
      await handleGetHfConfig(res);
    }
    return true;
  }
  if (pathname === '/v1/models/hf-config' && req.method === 'PUT') {
    if (await requireAdminRole(req, res)) {
      await handleUpdateHfConfig(req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/hf-config' && req.method === 'DELETE') {
    if (await requireAdminRole(req, res)) {
      await handleClearHfConfig(res);
    }
    return true;
  }

  if (pathname === '/v1/models/resource-config' && req.method === 'GET') {
    if (await requireAdminRole(req, res)) {
      await handleGetResourceConfig(activeModelsService, res);
    }
    return true;
  }
  if (pathname === '/v1/models/resource-config' && req.method === 'PUT') {
    if (await requireAdminRole(req, res)) {
      await handleUpdateResourceConfig(req, res);
    }
    return true;
  }
  if (pathname === '/v1/models' && req.method === 'GET') {
    await handleGetModelsOverview(activeModelsService, res, req);
    return true;
  }
  if (pathname === '/v1/models/browse' && req.method === 'GET') {
    if (await requireAdminRole(req, res)) {
      await handleBrowseModels(activeModelsService, parsedUrl, res);
    }
    return true;
  }
  if (pathname === '/v1/models/analyze' && req.method === 'POST') {
    if (await requireAdminRole(req, res)) {
      await handleAnalyzeModelTarget(activeModelsService, req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/download' && req.method === 'POST') {
    if (await requireAdminRole(req, res)) {
      await handleStartModelDownload(activeModelsService, req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/inspect-hf' && req.method === 'POST') {
    await handleInspectHfModel(req, res);
    return true;
  }
  if (pathname === '/v1/models/convert' && req.method === 'POST') {
    if (await requireAdminRole(req, res)) {
      await handleStartModelConversion(activeModelsService, req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/activate' && req.method === 'POST') {
    if (await requireAdminRole(req, res)) {
      await handleActivateModel(activeModelsService, req, res);
    }
    return true;
  }
  if (pathname === '/v1/models/warmup' && req.method === 'POST') {
    if (await requireAdminRole(req, res)) {
      await handleWarmupModel(activeModelsService, res);
    }
    return true;
  }

  const jobStreamMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)\/stream$/);
  if (jobStreamMatch && req.method === 'GET') {
    await handleStreamModelJob(activeModelsService, jobStreamMatch[1], req, res);
    return true;
  }

  const jobCancelMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)\/cancel$/);
  if (jobCancelMatch && req.method === 'POST') {
    if (await requireAdminRole(req, res)) {
      await handleCancelModelJob(activeModelsService, jobCancelMatch[1], res);
    }
    return true;
  }

  const jobMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)$/);
  if (jobMatch && req.method === 'GET') {
    await handleGetModelJob(activeModelsService, jobMatch[1], res);
    return true;
  }

  const modelSourceDelMatch = pathname.match(/^\/v1\/models\/([^/]+)\/source$/);
  if (modelSourceDelMatch && req.method === 'DELETE') {
    if (await requireAdminRole(req, res)) {
      await handleDeleteModelSource(activeModelsService, modelSourceDelMatch[1], res);
    }
    return true;
  }

  const stagingDelMatch = pathname.match(/^\/v1\/models\/staging\/([^/]+)$/);
  if (stagingDelMatch && req.method === 'DELETE') {
    if (await requireAdminRole(req, res)) {
      await handleDeleteStaging(activeModelsService, stagingDelMatch[1], res);
    }
    return true;
  }

  const modelDelMatch = pathname.match(/^\/v1\/models\/(.+)$/);
  if (modelDelMatch && req.method === 'DELETE') {
    if (await requireAdminRole(req, res)) {
      await handleDeleteInstalledModel(activeModelsService, modelDelMatch[1], res);
    }
    return true;
  }

  const modelSettingsMatch = pathname.match(/^\/v1\/models\/([^/]+)\/settings$/);
  if (modelSettingsMatch && req.method === 'GET') {
    await handleGetModelSettings(activeModelsService, modelSettingsMatch[1], res);
    return true;
  }
  if (modelSettingsMatch && req.method === 'PUT') {
    if (await requireAdminRole(req, res)) {
      await handleUpdateModelSettings(activeModelsService, modelSettingsMatch[1], req, res);
    }
    return true;
  }

  return false;
}
