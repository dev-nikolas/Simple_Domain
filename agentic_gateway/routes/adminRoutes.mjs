// Simple Domain — Rutas de Administración, Herramientas, MCP, Telemetría, Runtime y Cartuchos

import { sendError, sendJson } from '../views/jsonView.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { handleHealth, handleReady, handleServicesTelemetry } from '../controllers/healthController.mjs';
import { handleGetSystemStorage } from '../controllers/systemController.mjs';
import { handleExecuteTool } from '../controllers/toolController.mjs';
import { resolveShellApproval } from '../tools/shellExecutor.mjs';
import {
  getToolCategory,
  isToolEnabled,
  setToolEnabled,
  resolvePortScanApproval,
  resolveSshApproval,
  resolveCodeApproval,
  listActiveProcesses,
  killActiveProcess,
} from '../tools/index.mjs';
import { requireAdminRole } from '../controllers/modelsController.mjs';
import { resolveSessionUser } from '../controllers/sessionController.mjs';
import { authenticateGatewayRequest } from '../middleware/securityGuard.mjs';
import { extractGatewayKey } from '../services/auth/gatewayKeyVerifier.mjs';
import { syncConnectorStateToControlPlane } from '../tools/catalog.mjs';
import { tokenUsageTracker } from '../services/tokenUsageTracker.mjs';
import {
  handleListCartridges,
  handleCreateCartridge,
  handleDeleteCartridge,
  handleIngestCartridge,
  handleImportHfCartridge,
} from '../controllers/cartridgeController.mjs';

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

export async function handleAdminRoutes({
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
}) {
  if ((pathname === '/health' || pathname === '/v1/health') && req.method === 'GET') {
    await handleHealth(mcpClient, allTools, sessionStore, relicMemoryStore, res);
    return true;
  }

  if (pathname === '/ready' && req.method === 'GET') {
    await handleReady({
      mcpClient,
      relicEngineUrl: activeRuntimeManager?.getActiveEngineUrl?.(),
      res,
    });
    return true;
  }

  if (pathname === '/v1/system/storage' && req.method === 'GET') {
    if (await ensureAdmin(req, res)) {
      await handleGetSystemStorage({ req, res });
    }
    return true;
  }

  if (pathname === '/v1/system/pick-folder' && req.method === 'POST') {
    sendJson(res, 200, {
      path: null,
      cancelled: true,
      useWebExplorer: true,
      message: 'Usa el Explorador Web RELIC (/v1/fs/browse).',
    });
    return true;
  }

  // Herramientas MCP y Locales (/v1/connectors* y alias /v1/tools*)
  if ((pathname === '/v1/tools' || pathname === '/v1/connectors') && req.method === 'GET') {
    const normalizedTools = (allTools || []).map((t) => {
      const fn = t && t.function ? t.function : t;
      return {
        ...fn,
        category: (t && t.category) || getToolCategory(fn?.name),
        enabled: isToolEnabled(fn?.name),
      };
    });
    sendJson(res, 200, { tools: normalizedTools, connectors: normalizedTools });
    return true;
  }
  const toolToggleMatch = pathname.match(/^\/v1\/(?:tools|connectors)\/([^/]+)$/);
  if (toolToggleMatch && req.method === 'PATCH') {
    if (await ensureAdmin(req, res)) {
      const toolName = decodeURIComponent(toolToggleMatch[1]);
      await parseJsonBody(req, res, 16 * 1024, async (body) => {
        if (!body || typeof body.enabled !== 'boolean') {
          return sendError(res, 400, 'Campo booleano "enabled" requerido');
        }
        const enabled = setToolEnabled(toolName, body.enabled);
        const authHeader = req.headers?.authorization || '';
        if (authHeader) {
          await syncConnectorStateToControlPlane(toolName, enabled, authHeader);
        }
        return sendJson(res, 200, { name: toolName, enabled });
      });
    }
    return true;
  }
  if ((pathname === '/v1/tools/execute' || pathname === '/v1/connectors/execute') && req.method === 'POST') {
    await handleExecuteTool({ req, res, executeTool, mcpClient, relicMemoryStore, quarantineDir });
    return true;
  }
  if ((pathname === '/v1/tools/active' || pathname === '/v1/connectors/active') && req.method === 'GET') {
    const authUser = await ensureAuthenticatedUser(req, res);
    if (authUser) {
      const processes = listActiveProcesses();
      const visible = authUser.role === 'admin'
        ? processes
        : processes.filter((p) => p && p.ownerId && String(p.ownerId) === authUser.id);
      sendJson(res, 200, { processes: visible });
    }
    return true;
  }
  const killProcMatch = pathname.match(/^\/v1\/(?:tools|connectors)\/active\/([^/]+)\/kill$/);
  if (killProcMatch && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      const ok = killActiveProcess(decodeURIComponent(killProcMatch[1]));
      sendJson(res, ok ? 200 : 404, { killed: ok });
    }
    return true;
  }
  if ((pathname === '/v1/tools/approve' || pathname === '/v1/connectors/approve') && req.method === 'POST') {
    const authUser = await ensureAuthenticatedUser(req, res);
    if (authUser) {
      if (authUser.role !== 'admin') {
        sendError(res, 403, 'Acceso denegado: no se puede verificar propiedad de aprobación');
        return true;
      }
      await parseJsonBody(req, res, 16 * 1024, async (body) => {
        if (!body) return;
        try {
          const portScanOut = await resolvePortScanApproval(body.approvalId, Boolean(body.approved));
          if (portScanOut) return sendJson(res, 200, portScanOut);
          const sshOut = await resolveSshApproval(body.approvalId, Boolean(body.approved));
          if (sshOut) return sendJson(res, 200, sshOut);
          const codeOut = await resolveCodeApproval(body.approvalId, Boolean(body.approved));
          if (codeOut) return sendJson(res, 200, codeOut);
          const out = await resolveShellApproval(body.approvalId, Boolean(body.approved));
          sendJson(res, 200, out);
        } catch (err) {
          sendError(res, err.httpStatus || 400, err.message);
        }
      });
    }
    return true;
  }

  // Registro de Servidores MCP
  if (pathname === '/v1/mcp/servers' && req.method === 'GET') {
    if (await ensureAdmin(req, res)) {
      sendJson(res, 200, mcpRegistry.list());
    }
    return true;
  }
  if (pathname === '/v1/mcp/servers' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await parseJsonBody(req, res, 32 * 1024, async (body) => {
        if (!body) return;
        try {
          const created = await mcpRegistry.add(body);
          sendJson(res, 201, created);
        } catch (err) {
          sendError(res, 400, err.message);
        }
      });
    }
    return true;
  }
  const mcpDelMatch = pathname.match(/^\/v1\/mcp\/servers\/([^/]+)$/);
  if (mcpDelMatch && req.method === 'DELETE') {
    if (await ensureAdmin(req, res)) {
      const removed = await mcpRegistry.remove(decodeURIComponent(mcpDelMatch[1]));
      sendJson(res, removed ? 200 : 404, { removed });
    }
    return true;
  }

  // Telemetría
  if (pathname === '/v1/telemetry/consumption' && req.method === 'GET') {
    sendJson(res, 200, tokenUsageTracker.getSnapshot());
    return true;
  }
  if (pathname === '/v1/telemetry/services' && req.method === 'GET') {
    await handleServicesTelemetry({
      mcpClient,
      allTools,
      sessionStore,
      relicMemoryStore,
      relicEngineUrl: activeRuntimeManager.getActiveEngineUrl(),
      res,
    });
    return true;
  }
  if (pathname === '/v1/telemetry/consumption/reset' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      tokenUsageTracker.reset();
      sendJson(res, 200, tokenUsageTracker.getSnapshot());
    }
    return true;
  }

  // Runtime Local <-> Cloud & Fabric
  if (pathname === '/v1/gateway/runtime' && req.method === 'GET') {
    if (await ensureAdmin(req, res)) {
      try {
        const status = await activeRuntimeManager.getRuntimeStatus();
        sendJson(res, 200, status);
      } catch (err) {
        sendError(res, err.httpStatus || 500, err.message || 'Error consultando estado runtime');
      }
    }
    return true;
  }
  if (pathname === '/v1/runtime/config' && req.method === 'PUT') {
    if (await ensureAdmin(req, res)) {
      await parseJsonBody(req, res, 32 * 1024, async (body) => {
        if (!body) return;
        try {
          const result = await activeRuntimeManager.updateEngineRuntimeConfig(body);
          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, err.httpStatus || 400, {
            error: { code: err.code || 'ERR_RUNTIME_CONFIG', message: err.message },
          });
        }
      });
    }
    return true;
  }
  if (pathname === '/v1/gateway/cloud/activate' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await parseJsonBody(req, res, 32 * 1024, async (body) => {
        if (!body) return;
        try {
          const result = await activeRuntimeManager.activateCloud(body, {
            authHeader: req.headers?.authorization || '',
          });
          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, err.httpStatus || 400, {
            error: { code: err.code || 'ERR_CLOUD_ACTIVATE', message: err.message },
          });
        }
      });
    }
    return true;
  }
  if (pathname === '/v1/gateway/cloud/deactivate' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await parseJsonBody(req, res, 16 * 1024, async (body) => {
        if (!body) return;
        try {
          const result = await activeRuntimeManager.deactivateCloud(body);
          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, err.httpStatus || 400, {
            error: { code: err.code || 'ERR_CLOUD_DEACTIVATE', message: err.message },
          });
        }
      });
    }
    return true;
  }
  if (pathname === '/v1/fabric/status' && req.method === 'GET') {
    try {
      const status = await activeRuntimeManager.getFabricStatus();
      sendJson(res, 200, status);
    } catch (err) {
      sendError(res, err.httpStatus || 500, err.message || 'Error consultando estado Fabric');
    }
    return true;
  }
  if (pathname === '/v1/verify' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await parseJsonBody(req, res, 256 * 1024, async (body) => {
        if (!body) return;
        const out = await activeRuntimeManager.proxyVerify(body);
        sendJson(res, out.status, out.data);
      });
    }
    return true;
  }

  // Cartuchos Universales de Tema
  if (pathname === '/v1/cartridges/import' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleImportHfCartridge(req, res);
    }
    return true;
  }
  if (pathname === '/v1/cartridges' && req.method === 'GET') {
    const authUser = await ensureAuthenticatedUser(req, res);
    if (authUser) {
      await handleListCartridges(activeCartridgeService, res, req);
    }
    return true;
  }
  if (pathname === '/v1/cartridges' && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleCreateCartridge(activeCartridgeService, req, res);
    }
    return true;
  }
  const cartridgeIngestMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)\/ingest$/);
  if (cartridgeIngestMatch && req.method === 'POST') {
    if (await ensureAdmin(req, res)) {
      await handleIngestCartridge(activeCartridgeService, cartridgeIngestMatch[1], req, res);
    }
    return true;
  }
  const cartridgeDelMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)$/);
  if (cartridgeDelMatch && req.method === 'DELETE') {
    if (await ensureAdmin(req, res)) {
      await handleDeleteCartridge(activeCartridgeService, cartridgeDelMatch[1], res);
    }
    return true;
  }

  return false;
}
