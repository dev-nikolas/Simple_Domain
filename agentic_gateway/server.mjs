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
  HARNESS_PACKS_ENABLED,
  HARNESS_PACKS_DIR,
  HARNESS_PACK_ACTIVE_POINTER,
  HARNESS_PACK_MAX_TOKENS,
  HARNESS_PACK_RELOAD_MS,
} from './config.mjs';

import { SessionModel } from './models/SessionModel.mjs';
import { MemoryModel } from './models/MemoryModel.mjs';
import { SlotModel } from './models/SlotModel.mjs';
import { LOCAL_TOOLS, executeTool } from './tools/index.mjs';
import { RelicMcpClient } from './mcpClient.mjs';
import { createRouter } from './routes/router.mjs';
import { RuntimeTargetManager } from './services/RuntimeTargetManager.mjs';
import { ModelsService } from './services/modelsService.mjs';
import { ChatOrchestratorService } from './services/ChatOrchestratorService.mjs';
import { startGatewayHeartbeat, getRedisClient as getSecurityGuardRedis, closeRedisClient as closeSecurityGuardRedis } from './middleware/securityGuard.mjs';
import { closeResponseCacheRedis } from './services/responseCache.mjs';
import { startAuthRevocationSubscriber, invalidateUserAuthCaches } from './services/auth/revocationSubscriber.mjs';
import { clearGatewayKeyCacheForUser } from './services/auth/gatewayKeyVerifier.mjs';
import { clearRbacPolicyCache } from './services/auth/rbacPolicyGuard.mjs';
import { clearSessionAuthCacheForUser } from './controllers/sessionController.mjs';
import { seedDefaultSkillsToControlPlane } from './services/skills/SkillSeederAndLoader.mjs';
import { HarnessPackLoader } from './services/harness/HarnessPackLoader.mjs';

const SHUTDOWN_TIMEOUT_MS = 15_000;

async function startServer() {
  // 1. Inicializar loaders/modelos de dominio
  const sessionModel = new SessionModel(SESSIONS_FILE, DEFAULT_SYSTEM_PROMPT);
  const memoryModel = new MemoryModel(MEMORY_FILE);
  const harnessPackLoader = new HarnessPackLoader({
    enabled: HARNESS_PACKS_ENABLED,
    packsDir: HARNESS_PACKS_DIR,
    activePointerFile: HARNESS_PACK_ACTIVE_POINTER,
    maxPackTokens: HARNESS_PACK_MAX_TOKENS,
  });

  await sessionModel.init();
  await memoryModel.init();
  await harnessPackLoader.load({ force: true }).catch((err) => {
    console.warn('[HarnessPack] Carga inicial omitida:', err?.message || err);
  });
  let harnessReloadTimer = null;
  if (HARNESS_PACK_RELOAD_MS > 0) {
    harnessReloadTimer = setInterval(() => {
      harnessPackLoader.load({ force: false }).catch(() => {});
    }, HARNESS_PACK_RELOAD_MS);
    harnessReloadTimer.unref?.();
  }

  // 2. Inicializar Gestor Dinámico Local <-> Cloud (después de harness para warmup con prefijo real)
  const runtimeTargetManager = new RuntimeTargetManager({
    localUrl: RELIC_ENGINE_BASE_URL,
    harnessPackLoader,
  });
  const slotModel = new SlotModel({
    relicEngineBaseUrl: () => runtimeTargetManager.getActiveEngineUrl(),
    cacheDir: SLOTS_CACHE_DIR,
    maxBytes: MAX_SLOTS_CACHE_BYTES,
    tokenThreshold: KV_SAVE_TOKEN_THRESHOLD,
  });
  await slotModel.init();

  const modelsService = new ModelsService({
    relicEngineBaseUrl: RELIC_ENGINE_BASE_URL,
    runtimeTargetManager,
    slotPersistence: slotModel,
  });

  try {
    await fs.mkdir(QUARANTINE_DIR, { recursive: true });
  } catch (err) {
    console.warn('[Server] No se pudo crear directorio de cuarentena:', err.message);
  }

  // 3. Conectar al Microkernel MCP en Rust (si el binario fue compilado)
  const mcpClient = new RelicMcpClient();
  let mcpActive = false;
  try {
    await mcpClient.start();
    mcpActive = true;
  } catch (err) {
    console.log('[Agentic Gateway] MCP Rust no disponible:', err.message);
  }

  // 4. Catálogo unificado de herramientas (Rust MCP + Locales)
  const allTools = [...LOCAL_TOOLS, ...mcpClient.getOpenAiToolsSchema()];

  // 5. Singleton de ChatOrchestratorService para persistir CircuitBreakers, métricas y cachés de política
  const engineTargetUrl = process.env.CONVERSATIONAL_ENGINE_URL || runtimeTargetManager.getActiveChatUrl();
  const chatOrchestrator = new ChatOrchestratorService({
    sessionStore: sessionModel,
    memoryStore: memoryModel,
    runtimeTargetManager,
    modelsService,
    mcpClient,
    allTools,
    harnessPackLoader,
    conversationalEngineUrl: engineTargetUrl,
    relicCoreUrl: RELIC_ENGINE_URL,
  });

  // 6. Seguimiento de respuestas SSE activas para drenado limpio durante apagado
  const activeSseResponses = new Set();

  // 7. Enrutador MVC (Motor C99 dinámico Local <-> Cloud)
  const requestHandler = createRouter({
    sessionStore: sessionModel,
    relicMemoryStore: memoryModel,
    slotPersistence: slotModel,
    modelsService,
    runtimeTargetManager,
    chatOrchestrator,
    mcpClient,
    allTools,
    executeTool,
    quarantineDir: QUARANTINE_DIR,
    defaultSystemPrompt: DEFAULT_SYSTEM_PROMPT,
    relicEngineUrl: RELIC_ENGINE_URL,
    conversationalEngineUrl: engineTargetUrl,
    harnessPackLoader,
    activeSseResponses,
  });

  const server = http.createServer(requestHandler);
  let heartbeatHandle = null;
  let authRevocationHandle = null;
  let shuttingDown = false;

  const gracefulShutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Agentic Gateway] Señal ${signal} recibida. Iniciando drenado ordenado (${SHUTDOWN_TIMEOUT_MS}ms)...`);

    const forceExitTimer = setTimeout(() => {
      console.error('[Agentic Gateway] Tiempo de drenado agotado. Forzando salida.');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExitTimer.unref?.();

    if (harnessReloadTimer) {
      clearInterval(harnessReloadTimer);
      harnessReloadTimer = null;
    }
    if (heartbeatHandle && typeof heartbeatHandle.stop === 'function') {
      heartbeatHandle.stop();
      heartbeatHandle = null;
    }
    if (typeof runtimeTargetManager.stop === 'function') {
      try { runtimeTargetManager.stop(); } catch (err) { console.warn('[Shutdown] runtimeTargetManager.stop:', err?.message || err); }
    }
    if (typeof runtimeTargetManager.clearTimers === 'function') {
      try { runtimeTargetManager.clearTimers(); } catch (err) { console.warn('[Shutdown] runtimeTargetManager.clearTimers:', err?.message || err); }
    }

    // Cerrar servidor HTTP (deja de aceptar nuevas conexiones)
    const serverClosed = new Promise((resolve) => {
      server.close((err) => {
        if (err) console.warn('[Shutdown] server.close error:', err?.message || err);
        resolve();
      });
    });

    // Finalizar limpiamente streams SSE activos para evitar bloqueos de drenado
    for (const res of activeSseResponses) {
      try {
        if (res?.__sseEmitter && typeof res.__sseEmitter.endSilently === 'function') {
          res.__sseEmitter.endSilently();
        } else if (res && !res.writableEnded) {
          res.end();
        }
      } catch {
        // Ignorar errores al cerrar sockets ya desconectados
      }
    }
    activeSseResponses.clear();
    server.closeIdleConnections?.();

    await serverClosed;

    await Promise.allSettled([
      Promise.resolve().then(() => mcpClient?.stop?.()),
      Promise.resolve().then(() => sessionModel?.close?.()),
      Promise.resolve().then(() => authRevocationHandle?.stop?.()),
      Promise.resolve().then(() => closeSecurityGuardRedis?.()),
      Promise.resolve().then(() => closeResponseCacheRedis?.()),
    ]);

    clearTimeout(forceExitTimer);
    console.log('[Agentic Gateway] Drenado completado. Saliendo.');
    process.exit(0);
  };

  process.on('SIGTERM', () => { void gracefulShutdown('SIGTERM'); });
  process.on('SIGINT', () => { void gracefulShutdown('SIGINT'); });

  server.listen(PORT, HOST, () => {
    console.log(`[Agentic Gateway] En línea en http://${HOST}:${PORT}`);
    if (mcpActive) {
      console.log(`[Agentic Gateway] Microkernel MCP Rust conectado (${allTools.length} herramientas)`);
    } else {
      console.log(`[Agentic Gateway] Modo Soberano: ${LOCAL_TOOLS.length} herramientas locales JS activas`);
    }
    console.log(`[Agentic Gateway] Endpoint de inferencia: ${engineTargetUrl}`);
    console.log(`[Agentic Gateway] Sesiones: ${SESSIONS_FILE} | Memoria: ${MEMORY_FILE}`);
    heartbeatHandle = startGatewayHeartbeat({
      engineUrl: runtimeTargetManager.getActiveEngineUrl(),
      mcpClient,
    });
    startAuthRevocationSubscriber({
      onRevoked: (userId) => invalidateUserAuthCaches(userId, {
        modelPolicyGuard: chatOrchestrator.modelPolicyGuard,
        clearGatewayKeyCacheForUser,
        clearRbacPolicyCache,
        clearSessionAuthCacheForUser,
        getCommandRedis: getSecurityGuardRedis,
      }),
    }).then((handle) => {
      authRevocationHandle = handle;
    }).catch((err) => {
      console.warn('[AuthRevocation] No se pudo iniciar subscriber:', err?.message || err);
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
