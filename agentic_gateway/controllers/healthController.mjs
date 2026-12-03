// Simple Domain — Health Controller
// Principio de Responsabilidad Única (SRP): Diagnóstico de salud y métricas.

import { renderHealth } from '../views/healthView.mjs';
import { sendJson } from '../views/jsonView.mjs';

export function handleHealth(mcpClient, allTools, sessionStore, relicMemoryStore, res) {
  return renderHealth(res, {
    mcpInitialized: mcpClient.isInitialized,
    toolsCount: allTools.length,
    sessionsCount: sessionStore.sessions.size,
    memoriesCount: relicMemoryStore.getAll().length,
  });
}

function normalizeEngineBase(relicEngineUrl) {
  return String(relicEngineUrl || 'http://127.0.0.1:8080')
    .replace(/\/v1\/chat\/completions\/?$/i, '')
    .replace(/\/+$/, '');
}

async function probeJsonEndpoint(url, timeoutMs = 1500) {
  const t0 = Date.now();
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  const latencyMs = Date.now() - t0;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json().catch(() => ({}));
  return { latencyMs, data };
}

export async function handleReady({ mcpClient, relicEngineUrl, res }) {
  if (mcpClient?.isInitialized) {
    return sendJson(res, 200, { status: 'ready' });
  }

  const engineBase = normalizeEngineBase(relicEngineUrl);
  try {
    await probeJsonEndpoint(`${engineBase}/health`, 1500);
    return sendJson(res, 200, { status: 'ready' });
  } catch {
    return sendJson(res, 503, { status: 'not_ready' });
  }
}

export async function handleServicesTelemetry({
  mcpClient,
  allTools,
  sessionStore,
  relicMemoryStore,
  relicEngineUrl,
  res,
}) {
  const engineBase = normalizeEngineBase(relicEngineUrl);
  const [engineProbe, mcpPing] = await Promise.allSettled([
    probeJsonEndpoint(`${engineBase}/health`, 1500),
    mcpClient && typeof mcpClient.ping === 'function'
      ? mcpClient.ping()
      : Promise.resolve({
          online: Boolean(mcpClient?.isInitialized),
          transport: 'stdio',
          latencyMs: null,
          toolsCount: Array.isArray(allTools) ? allTools.length : 0,
        }),
  ]);

  const engineOk = engineProbe.status === 'fulfilled';
  const engineData = engineOk ? engineProbe.value.data : {};
  const mcpStatus = mcpPing.status === 'fulfilled'
    ? mcpPing.value
    : { online: Boolean(mcpClient?.isInitialized), transport: 'stdio', latencyMs: null };

  return sendJson(res, 200, {
    timestamp: Date.now(),
    gateway: {
      online: true,
      uptimeSec: Math.round(process.uptime()),
      sessionsCount: sessionStore?.sessions?.size || 0,
      memoriesCount: relicMemoryStore?.getAll?.().length || 0,
    },
    relicEngine: {
      online: engineOk,
      url: engineBase,
      latencyMs: engineOk ? engineProbe.value.latencyMs : null,
      modelLoaded: Boolean(engineData.model_loaded),
      warmedUp: Boolean(engineData.warmed_up),
      warmingUp: Boolean(engineData.warming_up),
      lastWarmupMs: Number(engineData.last_warmup_ms) || 0,
      activeModel: engineData.active_model || null,
      vramMb: engineData.vram_mb ?? 0,
      queueDepth: engineData.queue_depth ?? 0,
      slotsBusy: engineData.slots_busy ?? 0,
      slotsTotal: engineData.slots_total ?? 0,
      tokPerSec: engineData.decode_tok_s ?? 0,
    },
    relicMcp: {
      online: Boolean(mcpStatus.online),
      transport: mcpStatus.transport || 'stdio',
      latencyMs: mcpStatus.latencyMs ?? null,
      toolsCount: Array.isArray(allTools) ? allTools.length : (mcpStatus.toolsCount || 0),
    },
  });
}

