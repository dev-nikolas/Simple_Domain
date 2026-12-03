// Simple Domain — Rutas de Administración, Herramientas, MCP, Telemetría, Runtime y Cartuchos

import { spawn } from 'node:child_process';
import { sendError, sendJson } from '../views/jsonView.mjs';
import { parseJsonBody } from '../utils/httpBodyParser.mjs';
import { handleHealth, handleReady, handleServicesTelemetry } from '../controllers/healthController.mjs';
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
import { tokenUsageTracker } from '../services/tokenUsageTracker.mjs';
import {
  handleListCartridges,
  handleCreateCartridge,
  handleDeleteCartridge,
  handleIngestCartridge,
} from '../controllers/cartridgeController.mjs';

function pickFolderNative() {
  return new Promise((resolve) => {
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
  if (pathname === '/health' && req.method === 'GET') {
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

  if (pathname === '/v1/system/pick-folder' && req.method === 'POST') {
    const result = await pickFolderNative();
    sendJson(res, 200, result);
    return true;
  }

  // Herramientas MCP y Locales
  if (pathname === '/v1/tools' && req.method === 'GET') {
    const normalizedTools = (allTools || []).map((t) => {
      const fn = t && t.function ? t.function : t;
      return {
        ...fn,
        category: (t && t.category) || getToolCategory(fn?.name),
        enabled: isToolEnabled(fn?.name),
      };
    });
    sendJson(res, 200, { tools: normalizedTools });
    return true;
  }
  const toolToggleMatch = pathname.match(/^\/v1\/tools\/([^/]+)$/);
  if (toolToggleMatch && req.method === 'PATCH') {
    const toolName = decodeURIComponent(toolToggleMatch[1]);
    await parseJsonBody(req, res, 16 * 1024, async (body) => {
      if (!body || typeof body.enabled !== 'boolean') {
        return sendError(res, 400, 'Campo booleano "enabled" requerido');
      }
      const enabled = setToolEnabled(toolName, body.enabled);
      return sendJson(res, 200, { name: toolName, enabled });
    });
    return true;
  }
  if (pathname === '/v1/tools/execute' && req.method === 'POST') {
    await handleExecuteTool({ req, res, executeTool, mcpClient, relicMemoryStore, quarantineDir });
    return true;
  }
  if (pathname === '/v1/tools/active' && req.method === 'GET') {
    sendJson(res, 200, { processes: listActiveProcesses() });
    return true;
  }
  const killProcMatch = pathname.match(/^\/v1\/tools\/active\/([^/]+)\/kill$/);
  if (killProcMatch && req.method === 'POST') {
    const ok = killActiveProcess(decodeURIComponent(killProcMatch[1]));
    sendJson(res, ok ? 200 : 404, { killed: ok });
    return true;
  }
  if (pathname === '/v1/tools/approve' && req.method === 'POST') {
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
    return true;
  }

  // Registro de Servidores MCP
  if (pathname === '/v1/mcp/servers' && req.method === 'GET') {
    sendJson(res, 200, mcpRegistry.list());
    return true;
  }
  if (pathname === '/v1/mcp/servers' && req.method === 'POST') {
    await parseJsonBody(req, res, 32 * 1024, async (body) => {
      if (!body) return;
      try {
        const created = await mcpRegistry.add(body);
        sendJson(res, 201, created);
      } catch (err) {
        sendError(res, 400, err.message);
      }
    });
    return true;
  }
  const mcpDelMatch = pathname.match(/^\/v1\/mcp\/servers\/([^/]+)$/);
  if (mcpDelMatch && req.method === 'DELETE') {
    const removed = await mcpRegistry.remove(decodeURIComponent(mcpDelMatch[1]));
    sendJson(res, removed ? 200 : 404, { removed });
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
    tokenUsageTracker.reset();
    sendJson(res, 200, tokenUsageTracker.getSnapshot());
    return true;
  }

  // Runtime Local <-> Cloud & Fabric
  if (pathname === '/v1/gateway/runtime' && req.method === 'GET') {
    try {
      const status = await activeRuntimeManager.getRuntimeStatus();
      sendJson(res, 200, status);
    } catch (err) {
      sendError(res, err.httpStatus || 500, err.message || 'Error consultando estado runtime');
    }
    return true;
  }
  if (pathname === '/v1/runtime/config' && req.method === 'PUT') {
    if (await requireAdminRole(req, res)) {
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
    return true;
  }
  if (pathname === '/v1/gateway/cloud/deactivate' && req.method === 'POST') {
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
    await parseJsonBody(req, res, 256 * 1024, async (body) => {
      if (!body) return;
      const out = await activeRuntimeManager.proxyVerify(body);
      sendJson(res, out.status, out.data);
    });
    return true;
  }

  // Cartuchos Universales de Tema
  if (pathname === '/v1/cartridges' && req.method === 'GET') {
    await handleListCartridges(activeCartridgeService, res, req);
    return true;
  }
  if (pathname === '/v1/cartridges' && req.method === 'POST') {
    await handleCreateCartridge(activeCartridgeService, req, res);
    return true;
  }
  const cartridgeIngestMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)\/ingest$/);
  if (cartridgeIngestMatch && req.method === 'POST') {
    await handleIngestCartridge(activeCartridgeService, cartridgeIngestMatch[1], req, res);
    return true;
  }
  const cartridgeDelMatch = pathname.match(/^\/v1\/cartridges\/([^/]+)$/);
  if (cartridgeDelMatch && req.method === 'DELETE') {
    await handleDeleteCartridge(activeCartridgeService, cartridgeDelMatch[1], res);
    return true;
  }

  return false;
}
