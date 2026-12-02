// Simple Domain — Enrutador Principal MVC (routes/router.mjs)
// Principio de Responsabilidad Única: Mapeo de rutas a controladores MVC.

import { setCorsHeaders, sendNoContent, sendError, sendJson } from '../views/jsonView.mjs';
import { spawn } from 'node:child_process';
import { handleHealth, handleServicesTelemetry } from '../controllers/healthController.mjs';
import {
  handleListSessions,
  handleCreateSession,
  handleGetSession,
  handleUpdateSessionTitle,
  handleDeleteSession,
  handleSessionMessages,
} from '../controllers/sessionController.mjs';
import {
  handleListMemories,
  handleCreateMemory,
  handleDeleteMemory,
} from '../controllers/memoryController.mjs';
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
import { discoverModelsForHardware } from '../services/models/modelDiscoverer.mjs';
import { McpRegistryStore } from '../services/mcpRegistry.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { handleChatCompletion } from '../controllers/chatController.mjs';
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
} from '../controllers/modelsController.mjs';
import { tokenUsageTracker } from '../services/tokenUsageTracker.mjs';
import { ModelsService } from '../services/modelsService.mjs';
import { RuntimeTargetManager } from '../services/RuntimeTargetManager.mjs';
import { CartridgeService } from '../services/cartridges/cartridgeService.mjs';
import {
  handleListCartridges,
  handleCreateCartridge,
  handleDeleteCartridge,
  handleIngestCartridge,
} from '../controllers/cartridgeController.mjs';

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
  conversationalEngineUrl,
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
    setCorsHeaders(res);
    if (req.method === 'OPTIONS') return sendNoContent(res);

    const parsedUrl = new URL(req.url, `http://${req.headers?.host || 'localhost'}`);
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

    // 1. Diagnóstico de Salud
    if (pathname === '/health' && req.method === 'GET') {
      return handleHealth(mcpClient, allTools, sessionStore, relicMemoryStore, res);
    }

    if (pathname === '/v1/system/pick-folder' && req.method === 'POST') {
      const pickFolderNative = () =>
        new Promise((resolve) => {
          if (process.platform === 'win32') {
            const psScript = [
              'Add-Type -AssemblyName System.Windows.Forms',
              '$owner = New-Object System.Windows.Forms.Form',
              '$owner.TopMost = $true',
              '$owner.StartPosition = "Manual"',
              '$owner.Location = New-Object System.Drawing.Point(-2000, -2000)',
              '$owner.Size = New-Object System.Drawing.Size(1, 1)',
              '$owner.ShowInTaskbar = $false',
              '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
              '$d.Description = "Selecciona una carpeta donde pueda actuar el modelo RELIC"',
              '$d.ShowNewFolderButton = $true',
              'if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.SelectedPath }',
              '$owner.Dispose()',
            ].join('; ');
            const child = spawn('powershell', ['-NoProfile', '-STA', '-Command', psScript], { windowsHide: true });
            let out = '';
            child.stdout?.on('data', (d) => { out += d.toString('utf8'); });
            child.on('error', () => resolve({ path: null, cancelled: true }));
            child.on('close', () => {
              const selected = out.trim();
              resolve(selected ? { path: selected, cancelled: false } : { path: null, cancelled: true });
            });
            return;
          }
          const child = spawn('zenity', ['--file-selection', '--directory', '--title=Seleccionar carpeta']);
          let out = '';
          child.stdout?.on('data', (d) => { out += d.toString('utf8'); });
          child.on('error', () => resolve({ path: null, cancelled: true }));
          child.on('close', (code) => {
            const selected = out.trim();
            resolve(code === 0 && selected ? { path: selected, cancelled: false } : { path: null, cancelled: true });
          });
        });

      const result = await pickFolderNative();
      return sendJson(res, 200, result);
    }

    // 2. Sesiones
    if (pathname === '/v1/sessions' && req.method === 'GET') {
      return handleListSessions(sessionStore, res, req);
    }
    if (pathname === '/v1/sessions' && req.method === 'POST') {
      return handleCreateSession(sessionStore, req, res);
    }

    const sessionMatch = pathname.match(/^\/v1\/sessions\/([^/]+)$/);
    if (sessionMatch) {
      const sessionId = sessionMatch[1];
      if (req.method === 'GET') return handleGetSession(sessionStore, sessionId, parsedUrl, res);
      if (req.method === 'PATCH') return handleUpdateSessionTitle(sessionStore, sessionId, req, res);
      if (req.method === 'DELETE') return handleDeleteSession(sessionStore, slotPersistence, sessionId, res);
    }

    const messagesMatch = pathname.match(/^\/v1\/sessions\/([^/]+)\/messages$/);
    if (messagesMatch && req.method === 'POST') {
      return handleSessionMessages(sessionStore, messagesMatch[1], req, res);
    }

    // 3. Memoria Episódica
    if (pathname === '/v1/relic/memory' && req.method === 'GET') {
      return handleListMemories(relicMemoryStore, res);
    }
    if (pathname === '/v1/relic/memory' && req.method === 'POST') {
      return handleCreateMemory(relicMemoryStore, req, res);
    }

    const memMatch = pathname.match(/^\/v1\/relic\/memory\/([^/]+)$/);
    if (memMatch && req.method === 'DELETE') {
      return handleDeleteMemory(relicMemoryStore, memMatch[1], res);
    }

    // 4. Herramientas MCP
    if (pathname === '/v1/tools' && req.method === 'GET') {
      const normalizedTools = (allTools || []).map((t) => {
        const fn = t && t.function ? t.function : t;
        return {
          ...fn,
          category: (t && t.category) || getToolCategory(fn?.name),
          enabled: isToolEnabled(fn?.name),
        };
      });
      return sendJson(res, 200, { tools: normalizedTools });
    }
    const toolToggleMatch = pathname.match(/^\/v1\/tools\/([^/]+)$/);
    if (toolToggleMatch && req.method === 'PATCH') {
      const toolName = decodeURIComponent(toolToggleMatch[1]);
      return parseJsonBody(req, res, 16 * 1024, async (body) => {
        if (!body || typeof body.enabled !== 'boolean') {
          return sendError(res, 400, 'Campo booleano "enabled" requerido');
        }
        const enabled = setToolEnabled(toolName, body.enabled);
        return sendJson(res, 200, { name: toolName, enabled });
      });
    }
    if (pathname === '/v1/tools/execute' && req.method === 'POST') {
      return handleExecuteTool({ req, res, executeTool, mcpClient, relicMemoryStore, quarantineDir });
    }
    if (pathname === '/v1/tools/active' && req.method === 'GET') {
      return sendJson(res, 200, { processes: listActiveProcesses() });
    }
    const killProcMatch = pathname.match(/^\/v1\/tools\/active\/([^/]+)\/kill$/);
    if (killProcMatch && req.method === 'POST') {
      const ok = killActiveProcess(decodeURIComponent(killProcMatch[1]));
      return sendJson(res, ok ? 200 : 404, { killed: ok });
    }
    if (pathname === '/v1/mcp/servers' && req.method === 'GET') {
      return sendJson(res, 200, mcpRegistry.list());
    }
    if (pathname === '/v1/mcp/servers' && req.method === 'POST') {
      return parseJsonBody(req, res, 32 * 1024, async (body) => {
        if (!body) return;
        try {
          const created = await mcpRegistry.add(body);
          sendJson(res, 201, created);
        } catch (err) {
          sendError(res, 400, err.message);
        }
      });
    }
    const mcpDelMatch = pathname.match(/^\/v1\/mcp\/servers\/([^/]+)$/);
    if (mcpDelMatch && req.method === 'DELETE') {
      const removed = await mcpRegistry.remove(decodeURIComponent(mcpDelMatch[1]));
      return sendJson(res, removed ? 200 : 404, { removed });
    }
    if (pathname === '/v1/feedback' && req.method === 'POST') {
      return parseJsonBody(req, res, 16 * 1024, async (body) => {
        if (!body || !body.rating) return sendError(res, 400, 'Campo rating requerido');
        if (relicMemoryStore && body.note) {
          await relicMemoryStore.add(`Feedback:${body.rating}`, String(body.note).slice(0, 300)).catch(() => {});
        }
        sendJson(res, 200, { ok: true, rating: body.rating });
      });
    }
    if (pathname === '/v1/models/discover' && req.method === 'GET') {
      const task = parsedUrl.searchParams.get('task') || 'all';
      const q = parsedUrl.searchParams.get('q') || '';
      const result = await discoverModelsForHardware({ task, query: q });
      return sendJson(res, 200, result);
    }

    // 4.5. Gestión Universal de Modelos RELIC (.relic, Descarga en 2 pasos, Conversión y Hot-Swap)
    if (pathname === '/v1/models' && req.method === 'GET') {
      return handleGetModelsOverview(activeModelsService, res);
    }
    if (pathname === '/v1/models/browse' && req.method === 'GET') {
      return handleBrowseModels(activeModelsService, parsedUrl, res);
    }
    if (pathname === '/v1/models/analyze' && req.method === 'POST') {
      return handleAnalyzeModelTarget(activeModelsService, req, res);
    }
    if (pathname === '/v1/models/download' && req.method === 'POST') {
      return handleStartModelDownload(activeModelsService, req, res);
    }
    if (pathname === '/v1/models/inspect-hf' && req.method === 'POST') {
      return handleInspectHfModel(req, res);
    }
    if (pathname === '/v1/models/convert' && req.method === 'POST') {
      return handleStartModelConversion(activeModelsService, req, res);
    }
    if (pathname === '/v1/models/activate' && req.method === 'POST') {
      return handleActivateModel(activeModelsService, req, res);
    }
    if (pathname === '/v1/models/warmup' && req.method === 'POST') {
      return handleWarmupModel(activeModelsService, res);
    }
    if (pathname === '/v1/telemetry/consumption' && req.method === 'GET') {
      return sendJson(res, 200, tokenUsageTracker.getSnapshot());
    }
    if (pathname === '/v1/telemetry/services' && req.method === 'GET') {
      return handleServicesTelemetry({
        mcpClient,
        allTools,
        sessionStore,
        relicMemoryStore,
        relicEngineUrl: activeRuntimeManager.getActiveEngineUrl(),
        res,
      });
    }
    if (pathname === '/v1/telemetry/consumption/reset' && req.method === 'POST') {
      tokenUsageTracker.reset();
      return sendJson(res, 200, tokenUsageTracker.getSnapshot());
    }

    // 4.55. Control Dinámico Local <-> Cloud & Runtime Config (/v1/gateway/*, /v1/runtime/config)
    if (pathname === '/v1/gateway/runtime' && req.method === 'GET') {
      try {
        const status = await activeRuntimeManager.getRuntimeStatus();
        return sendJson(res, 200, status);
      } catch (err) {
        return sendError(res, err.httpStatus || 500, err.message || 'Error consultando estado runtime');
      }
    }
    if (pathname === '/v1/runtime/config' && req.method === 'PUT') {
      return parseJsonBody(req, res, 32 * 1024, async (body) => {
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
    if (pathname === '/v1/gateway/cloud/activate' && req.method === 'POST') {
      return parseJsonBody(req, res, 32 * 1024, async (body) => {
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
    if (pathname === '/v1/gateway/cloud/deactivate' && req.method === 'POST') {
      return parseJsonBody(req, res, 16 * 1024, async (body) => {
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
    if (pathname === '/v1/fabric/status' && req.method === 'GET') {
      try {
        const status = await activeRuntimeManager.getFabricStatus();
        return sendJson(res, 200, status);
      } catch (err) {
        return sendError(res, err.httpStatus || 500, err.message || 'Error consultando estado Fabric');
      }
    }
    if (pathname === '/v1/verify' && req.method === 'POST') {
      return parseJsonBody(req, res, 256 * 1024, async (body) => {
        if (!body) return;
        const out = await activeRuntimeManager.proxyVerify(body);
        sendJson(res, out.status, out.data);
      });
    }

    const jobStreamMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)\/stream$/);
    if (jobStreamMatch && req.method === 'GET') {
      return handleStreamModelJob(activeModelsService, jobStreamMatch[1], req, res);
    }

    const jobCancelMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)\/cancel$/);
    if (jobCancelMatch && req.method === 'POST') {
      return handleCancelModelJob(activeModelsService, jobCancelMatch[1], res);
    }

    const jobMatch = pathname.match(/^\/v1\/models\/jobs\/([^/]+)$/);
    if (jobMatch && req.method === 'GET') {
      return handleGetModelJob(activeModelsService, jobMatch[1], res);
    }

    const modelSourceDelMatch = pathname.match(/^\/v1\/models\/([^/]+)\/source$/);
    if (modelSourceDelMatch && req.method === 'DELETE') {
      return handleDeleteModelSource(activeModelsService, modelSourceDelMatch[1], res);
    }

    const stagingDelMatch = pathname.match(/^\/v1\/models\/staging\/([^/]+)$/);
    if (stagingDelMatch && req.method === 'DELETE') {
      return handleDeleteStaging(activeModelsService, stagingDelMatch[1], res);
    }

    const modelDelMatch = pathname.match(/^\/v1\/models\/(.+)$/);
    if (modelDelMatch && req.method === 'DELETE') {
      return handleDeleteInstalledModel(activeModelsService, modelDelMatch[1], res);
    }

    const modelSettingsMatch = pathname.match(/^\/v1\/models\/([^/]+)\/settings$/);
    if (modelSettingsMatch && req.method === 'GET') {
      return handleGetModelSettings(activeModelsService, modelSettingsMatch[1], res);
    }
    if (modelSettingsMatch && req.method === 'PUT') {
      return handleUpdateModelSettings(activeModelsService, modelSettingsMatch[1], req, res);
    }

    // 4.6 Cartuchos Universales de Tema (/v1/cartridges)
    if (pathname === '/v1/tools/approve' && req.method === 'POST') {
      return parseJsonBody(req, res, 16 * 1024, async (body) => {
        if (!body) return;
        try {
          const portScanOut = await resolvePortScanApproval(body.approvalId, Boolean(body.approved));
          if (portScanOut) {
            return sendJson(res, 200, portScanOut);
          }
          const sshOut = await resolveSshApproval(body.approvalId, Boolean(body.approved));
          if (sshOut) {
            return sendJson(res, 200, sshOut);
          }
          const codeOut = await resolveCodeApproval(body.approvalId, Boolean(body.approved));
          if (codeOut) {
            return sendJson(res, 200, codeOut);
          }
          const out = await resolveShellApproval(body.approvalId, Boolean(body.approved));
          sendJson(res, 200, out);
        } catch (err) {
          sendError(res, err.httpStatus || 400, err.message);
        }
      });
    }
    if (pathname === '/v1/cartridges' && req.method === 'GET') {
      return handleListCartridges(activeCartridgeService, res, req);
    }
    if (pathname === '/v1/cartridges' && req.method === 'POST') {
      return handleCreateCartridge(activeCartridgeService, req, res);
    }
    const cartridgeIngestMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)\/ingest$/);
    if (cartridgeIngestMatch && req.method === 'POST') {
      return handleIngestCartridge(activeCartridgeService, cartridgeIngestMatch[1], req, res);
    }
    const cartridgeDelMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)$/);
    if (cartridgeDelMatch && req.method === 'DELETE') {
      return handleDeleteCartridge(activeCartridgeService, cartridgeDelMatch[1], res);
    }

    // 5. Inferencia RELIC
    if (pathname === '/v1/chat/completions' && req.method === 'POST') {
      return handleChatCompletion({
        req,
        res,
        relicMemoryStore,
        slotPersistence,
        sessionStore,
        allTools,
        defaultSystemPrompt,
        relicEngineUrl: activeRuntimeManager.getActiveChatUrl(),
        conversationalEngineUrl: process.env.CONVERSATIONAL_ENGINE_URL || activeRuntimeManager.getActiveChatUrl(),
        runtimeTargetManager: activeRuntimeManager,
      });
    }

    return sendError(res, 404, 'Endpoint no encontrado');
  };
}

export const createRequestHandler = createRouter;
