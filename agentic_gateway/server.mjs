// Simple Domain — Agentic Gateway & Session Manager (MVC Architecture)
// Bootstrap modularizado que coordina Modelos, Controladores y Adaptadores externos.
import http from 'node:http';
import fs from 'node:fs/promises';

import {
  PORT,
  HOST,
  RELIC_ENGINE_URL,
  RELIC_ENGINE_BASE_URL,
  CONVERSATIONAL_ENGINE_URL,
  SESSIONS_FILE,
  MEMORY_FILE,
  QUARANTINE_DIR,
  SLOTS_CACHE_DIR,
  MAX_SLOTS_CACHE_BYTES,
  KV_SAVE_TOKEN_THRESHOLD,
  DEFAULT_SYSTEM_PROMPT,
} from './config.mjs';

import { SessionModel } from './models/SessionModel.mjs';
import { MemoryModel } from './models/MemoryModel.mjs';
import { SlotModel } from './models/SlotModel.mjs';
import { LOCAL_TOOLS, executeTool } from './tools/index.mjs';
import { RelicMcpClient } from './mcpClient.mjs';
import { createRouter } from './routes/router.mjs';
import { RuntimeTargetManager } from './services/RuntimeTargetManager.mjs';
import { startGatewayHeartbeat } from './middleware/securityGuard.mjs';
import { seedDefaultSkillsToControlPlane } from './services/skills/SkillSeederAndLoader.mjs';

async function startServer() {
  // 1. Inicializar Gestor Dinámico Local <-> Cloud y Modelos de Dominio
  const runtimeTargetManager = new RuntimeTargetManager({
    localUrl: RELIC_ENGINE_BASE_URL,
  });
  const sessionModel = new SessionModel(SESSIONS_FILE, DEFAULT_SYSTEM_PROMPT);
  const memoryModel = new MemoryModel(MEMORY_FILE);
  const slotModel = new SlotModel({
    relicEngineBaseUrl: () => runtimeTargetManager.getActiveEngineUrl(),
    cacheDir: SLOTS_CACHE_DIR,
    maxBytes: MAX_SLOTS_CACHE_BYTES,
    tokenThreshold: KV_SAVE_TOKEN_THRESHOLD,
  });

  await sessionModel.init();
  await memoryModel.init();
  await slotModel.init();

  try {
    await fs.mkdir(QUARANTINE_DIR, { recursive: true });
  } catch (err) {
    console.warn('[Server] No se pudo crear directorio de cuarentena:', err.message);
  }

  // 2. Conectar al Microkernel MCP en Rust (si el binario fue compilado)
  const mcpClient = new RelicMcpClient();
  let mcpActive = false;
  try {
    await mcpClient.start();
    mcpActive = true;
  } catch (err) {
    console.log('[Agentic Gateway] MCP Rust no disponible:', err.message);
  }

  // 3. Catálogo unificado de herramientas (Rust MCP + Locales)
  const allTools = [...LOCAL_TOOLS, ...mcpClient.getOpenAiToolsSchema()];

  // 4. Enrutador MVC (Motor C99 dinámico Local <-> Cloud)
  const engineTargetUrl = process.env.CONVERSATIONAL_ENGINE_URL || runtimeTargetManager.getActiveChatUrl();
  const requestHandler = createRouter({
    sessionStore: sessionModel,
    relicMemoryStore: memoryModel,
    slotPersistence: slotModel,
    runtimeTargetManager,
    mcpClient,
    allTools,
    executeTool,
    quarantineDir: QUARANTINE_DIR,
    defaultSystemPrompt: DEFAULT_SYSTEM_PROMPT,
    relicEngineUrl: RELIC_ENGINE_URL,
    conversationalEngineUrl: engineTargetUrl,
  });

  const server = http.createServer(requestHandler);

  server.listen(PORT, HOST, () => {
    console.log(`[Agentic Gateway] En línea en http://${HOST}:${PORT}`);
    if (mcpActive) {
      console.log(`[Agentic Gateway] Microkernel MCP Rust conectado (${allTools.length} herramientas)`);
    } else {
      console.log(`[Agentic Gateway] Modo Soberano: ${LOCAL_TOOLS.length} herramientas locales JS activas`);
    }
    console.log(`[Agentic Gateway] Endpoint de inferencia: ${engineTargetUrl}`);
    console.log(`[Agentic Gateway] Sesiones: ${SESSIONS_FILE} | Memoria: ${MEMORY_FILE}`);
    startGatewayHeartbeat({
      engineUrl: runtimeTargetManager.getActiveEngineUrl(),
      mcpClient,
    });
    seedDefaultSkillsToControlPlane().catch((err) => {
      console.warn('[Skills] Error en seed inicial:', err?.message || err);
    });
  });
}

startServer().catch((e) => {
  console.error('[Agentic Gateway] Error fatal:', e);
  process.exit(1);
});
