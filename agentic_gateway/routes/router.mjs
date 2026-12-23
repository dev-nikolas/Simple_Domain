// Simple Domain — Enrutador Principal MVC (routes/router.mjs)
// Principio de Responsabilidad Única: Mapeo de rutas a sub-enrutadores MVC.

import { setCorsHeaders, sendNoContent, sendError } from '../views/jsonView.mjs';
import { McpRegistryStore } from '../services/mcpRegistry.mjs';
import { ModelsService } from '../services/modelsService.mjs';
import { RuntimeTargetManager } from '../services/RuntimeTargetManager.mjs';
import { CartridgeService } from '../services/cartridges/cartridgeService.mjs';
import { ChatOrchestratorService } from '../services/ChatOrchestratorService.mjs';
import { checkRateLimit, authenticateGatewayRequest } from '../middleware/securityGuard.mjs';
import { extractGatewayKey } from '../services/auth/gatewayKeyVerifier.mjs';
import { resolveSessionUser } from '../controllers/sessionController.mjs';
import { handleAdminRoutes } from './adminRoutes.mjs';
import { handleModelsRoutes } from './modelsRoutes.mjs';
import { handleChatRoutes } from './chatRoutes.mjs';
import { handleAgentRoutes } from './agentRoutes.mjs';
import { handleFsRoutes } from './fsRoutes.mjs';
import { handleCartridgeImportRoute } from './cartridges.mjs';
import { handleSetupRoutes } from './setupRoutes.mjs';
import { handleConnectionRoutes } from './connectionRoutes.mjs';

const EXTERNAL_KEY_PREFIX_RE = /^(?:AIza|sk-|AKIA|ASIA|ghp_|hf_)/i;

function isPublicV1Path(pathname, method) {
  if (method === 'OPTIONS') return true;
  if (method === 'GET' && pathname === '/v1/health') return true;
  if (method === 'GET' && /^\/v1\/documents\/download\/[^/]+$/.test(pathname)) return true;
  return false;
}

export function createRouter({
  sessionStore,
  relicMemoryStore,
  slotPersistence,
  modelsService,
  runtimeTargetManager,
  chatOrchestrator = null,
  mcpClient,
  allTools,
  executeTool,
  quarantineDir,
  defaultSystemPrompt,
  relicEngineUrl,
  harnessPackLoader = null,
  activeSseResponses = null,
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

  const activeChatOrchestrator =
    chatOrchestrator ||
    new ChatOrchestratorService({
      sessionStore,
      memoryStore: relicMemoryStore,
      runtimeTargetManager: activeRuntimeManager,
      modelsService: activeModelsService,
      mcpClient,
      allTools,
      harnessPackLoader,
      relicCoreUrl: relicEngineUrl,
    });

  const handler = async (req, res) => {
    setCorsHeaders(res, req);
    if (req.method === 'OPTIONS') return sendNoContent(res, req);

    const parsedUrl = new URL(req.url, `http://${req.headers?.host || 'localhost'}`);
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

    if (pathname === '/v1/chat/completions' && req.method === 'POST') {
      if (!(await checkRateLimit(req, res, { keyPrefix: 'rl:chat', limit: 30, windowSec: 60 }))) return;
    } else if (pathname.startsWith('/v1/')) {
      if (!(await checkRateLimit(req, res, { keyPrefix: 'rl:api', limit: 120, windowSec: 60 }))) return;
    }

    if (pathname.startsWith('/v1/') && !isPublicV1Path(pathname, req.method)) {
      const gwKey = extractGatewayKey(req);
      const hasExplicitGwHeader = Boolean(req?.headers?.['x-relic-gateway-key']);
      const authHeader = String(req?.headers?.authorization || '').trim();
      const bearerMatch = authHeader.match(/^Bearer\s+(\S+)$/i);
      const isExternalBearer = Boolean(bearerMatch && EXTERNAL_KEY_PREFIX_RE.test(bearerMatch[1]));
      const isTestUnauthAllowed =
        process.env.NODE_ENV !== 'production' &&
        process.env.ALLOW_UNAUTH_SESSIONS_FOR_TEST === '1';

      if (!gwKey && !hasExplicitGwHeader && !authHeader && isTestUnauthAllowed) {
        const testUser = await resolveSessionUser(req, res);
        if (!testUser) return;
        req.gatewayUser = { valid: true, userId: testUser.id, role: testUser.role };
      } else if (gwKey || hasExplicitGwHeader || !bearerMatch || isExternalBearer) {
        const gwUser = await authenticateGatewayRequest(req, res);
        if (!gwUser) return;
      } else {
        const authUser = await resolveSessionUser(req, res);
        if (!authUser) return;
        req.gatewayUser = {
          valid: true,
          userId: authUser.id,
          role: authUser.role,
          email: authUser.email,
        };
      }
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
      chatOrchestrator: activeChatOrchestrator,
      mcpClient,
      allTools,
      defaultSystemPrompt,
      activeRuntimeManager,
      harnessPackLoader,
      activeSseResponses,
    })) {
      return;
    }

    return sendError(res, 404, 'Endpoint no encontrado');
  };

  handler.chatOrchestrator = activeChatOrchestrator;
  return handler;
}

export const createRequestHandler = createRouter;
