// Simple Domain — Enrutador Principal MVC (routes/router.mjs)
// Principio de Responsabilidad Única: Mapeo de rutas a sub-enrutadores MVC.

import { setCorsHeaders, sendNoContent, sendError } from '../views/jsonView.mjs';
import { McpRegistryStore } from '../services/mcpRegistry.mjs';
import { ModelsService } from '../services/modelsService.mjs';
import { RuntimeTargetManager } from '../services/RuntimeTargetManager.mjs';
import { CartridgeService } from '../services/cartridges/cartridgeService.mjs';
import { checkRateLimit, authenticateGatewayRequest } from '../middleware/securityGuard.mjs';
import { extractGatewayKey } from '../services/auth/gatewayKeyVerifier.mjs';
import { handleAdminRoutes } from './adminRoutes.mjs';
import { handleModelsRoutes } from './modelsRoutes.mjs';
import { handleChatRoutes } from './chatRoutes.mjs';
import { handleAgentRoutes } from './agentRoutes.mjs';
import { handleFsRoutes } from './fsRoutes.mjs';
import { handleCartridgeImportRoute } from './cartridges.mjs';
import { handleSetupRoutes } from './setupRoutes.mjs';
import { handleConnectionRoutes } from './connectionRoutes.mjs';

export function createRouter({
  sessionStore,
  relicMemoryStore,
  slotPersistence,
  modelsService,
  runtimeTargetManager,
  mcpClient,
  allTools,
  executeTool,
  quarantineDir,
  defaultSystemPrompt,
  relicEngineUrl,
  harnessPackLoader = null,
}) {
  const defaultLocalBase = (relicEngineUrl || 'http://127.0.0.1:8080').replace(/\/+$/, '').split('/v1')[0];
  const activeRuntimeManager =
    runtimeTargetManager ||
    new RuntimeTargetManager({
      localUrl: defaultLocalBase,
    });

  const activeModelsService =
    modelsService ||
    new ModelsService({
      relicEngineBaseUrl: defaultLocalBase,
      runtimeTargetManager: activeRuntimeManager,
      slotPersistence,
    });
  const activeCartridgeService = new CartridgeService({ modelsDir: activeModelsService.modelsDir });
  const mcpRegistry = new McpRegistryStore();
  mcpRegistry.init().catch(() => {});

  return async (req, res) => {
    setCorsHeaders(res, req);
    if (req.method === 'OPTIONS') return sendNoContent(res, req);

    const parsedUrl = new URL(req.url, `http://${req.headers?.host || 'localhost'}`);
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

    if (pathname === '/v1/chat/completions' && req.method === 'POST') {
      if (!(await checkRateLimit(req, res, { keyPrefix: 'rl:chat', limit: 30, windowSec: 60 }))) return;
    } else if (pathname.startsWith('/v1/')) {
      if (!(await checkRateLimit(req, res, { keyPrefix: 'rl:api', limit: 120, windowSec: 60 }))) return;
    }

    if (pathname.startsWith('/v1/') && extractGatewayKey(req)) {
      const gwUser = await authenticateGatewayRequest(req, res);
      if (!gwUser) return;
    }

    if (await handleSetupRoutes({
      pathname,
      req,
      res,
      activeModelsService,
      activeRuntimeManager,
    })) {
      return;
    }

    if (await handleConnectionRoutes({
      pathname,
      req,
      res,
    })) {
      return;
    }

    if (await handleAdminRoutes({
      pathname,
      req,
      res,
      sessionStore,
      relicMemoryStore,
      mcpClient,
      allTools,
      executeTool,
      quarantineDir,
      activeRuntimeManager,
      activeCartridgeService,
      mcpRegistry,
    })) {
      return;
    }

    if (await handleCartridgeImportRoute(req, res, activeCartridgeService)) {
      return;
    }

    if (await handleModelsRoutes({
      pathname,
      parsedUrl,
      req,
      res,
      activeModelsService,
    })) {
      return;
    }

    if (await handleAgentRoutes({
      pathname, req, res, activeRuntimeManager, allTools, executeTool,
    })) {
      return;
    }

    if (await handleFsRoutes({
      pathname, parsedUrl, req, res,
    })) {
      return;
    }

    if (await handleChatRoutes({
      pathname,
      parsedUrl,
      req,
      res,
      sessionStore,
      relicMemoryStore,
      slotPersistence,
      modelsService: activeModelsService,
      mcpClient,
      allTools,
      defaultSystemPrompt,
      activeRuntimeManager,
      harnessPackLoader,
    })) {
      return;
    }

    return sendError(res, 404, 'Endpoint no encontrado');
  };
}

export const createRequestHandler = createRouter;
