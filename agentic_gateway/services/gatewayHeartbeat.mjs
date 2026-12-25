// Simple Domain — Gateway Heartbeat & Inter-Service Latency Telemetry
// Mide latencias hacia Control Plane, Motor C99, Redis y RELIC MCP (stdio) y las reporta periódicamente.

import { config } from '../config.mjs';

async function probeHttpLatency(fetchClient, url, timeoutMs = 2000) {
  const t0 = Date.now();
  try {
    const resp = await fetchClient(url, { method: 'GET', signal: AbortSignal.timeout(timeoutMs) });
    const latencyMs = Date.now() - t0;
    const data = typeof resp?.json === 'function'
      ? await resp.json().catch(() => ({}))
      : {};
    if (typeof resp?.json !== 'function') {
      try { await resp?.body?.cancel?.(); } catch { /* ignore body cancel errors */ }
    }
    return { ok: Boolean(resp?.ok), latencyMs, data };
  } catch {
    return { ok: false, latencyMs: null, data: {} };
  }
}

async function probeRedisLatency(getRedisClient) {
  if (typeof getRedisClient !== 'function') return null;
  try {
    const client = await getRedisClient();
    if (!client || typeof client.ping !== 'function') return null;
    const t0 = Date.now();
    await client.ping();
    return Date.now() - t0;
  } catch {
    return null;
  }
}

async function probeMcpLatency(mcpClient) {
  if (!mcpClient) return { online: false, latencyMs: null };
  if (typeof mcpClient.ping === 'function') {
    const res = await mcpClient.ping();
    return { online: Boolean(res?.online), latencyMs: res?.latencyMs ?? null };
  }
  return { online: Boolean(mcpClient.isInitialized), latencyMs: null };
}

/**
 * Envía heartbeat periódico (cada 10s por defecto) al Control Plane con telemetría de latencias.
 */
export function createGatewayHeartbeat({
  controlPlaneUrl,
  secret,
  engineUrl,
  mcpClient = null,
  getRedisClient = null,
  getActiveStreamsCount = () => 0,
  intervalMs = 10_000,
  fetchClient = globalThis.fetch,
} = {}) {
  const cpBase = String(
    controlPlaneUrl || process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100'
  ).replace(/\/+$/, '');
  const engBase = String(
    engineUrl || process.env.RELIC_SERVER_URL || config.RELIC_ENGINE_BASE_URL || 'http://127.0.0.1:8080'
  ).replace(/\/+$/, '').split('/v1')[0];

  let lastControlPlaneMs = null;
  let lastCpuUsage = process.cpuUsage();
  let lastCpuCheckMs = Date.now();
  let stopped = false;

  const sendHeartbeat = async () => {
    if (stopped) return;
    const token = String(
      secret
      || process.env.CONTROL_PLANE_INTERNAL_SECRET
      || process.env.CONTROL_PLANE_SECRET
      || process.env.CONTROL_PLANE_SERVICE_TOKEN
      || config.CONTROL_PLANE_SERVICE_TOKEN
      || ''
    ).trim();

    const [engProbe, cpProbe, gatewayToRedisMs, mcpProbe] = await Promise.all([
      probeHttpLatency(fetchClient, `${engBase}/health`, 2000),
      probeHttpLatency(fetchClient, `${cpBase}/health`, 1500),
      probeRedisLatency(getRedisClient),
      probeMcpLatency(mcpClient),
    ]);

    const engineOnline = engProbe.ok;
    const gatewayToEngineMs = engProbe.ok ? engProbe.latencyMs : null;
    const engineData = engProbe.data || {};
    const activeModel = engineData.active_model || null;
    const vramMb = engineData.vram_mb ?? 0;
    const queueDepth = engineData.queue_depth ?? 0;
    const slotsBusy = engineData.slots_busy ?? 0;
    const slotsTotal = engineData.slots_total ?? 0;
    const tokPerSec = engineData.decode_tok_s ?? 0;
    const gatewayToControlPlaneMs = cpProbe.ok ? cpProbe.latencyMs : lastControlPlaneMs;
    const gatewayToMcpMs = mcpProbe.latencyMs;

    const mem = process.memoryUsage();
    const rssMb = Math.round(mem.rss / (1024 * 1024));
    const heapMb = Math.round(mem.heapUsed / (1024 * 1024));
    const nowMs = Date.now();
    const elapsedUs = Math.max(1000, (nowMs - lastCpuCheckMs) * 1000);
    const cpuDelta = process.cpuUsage(lastCpuUsage);
    lastCpuUsage = process.cpuUsage();
    lastCpuCheckMs = nowMs;
    const cpuPercent = Math.round(((cpuDelta.user + cpuDelta.system) / elapsedUs) * 1000) / 10;
    const mcpToolsCount = mcpClient?.tools?.length ?? 0;
    const activeStreams = getActiveStreamsCount();
    const mcpStatus = mcpProbe.online ? 'online' : 'offline';
    const modelLabel = activeModel || (engineOnline ? 'loaded' : 'none');

    const serviceReason = [
      `streams=${activeStreams}`,
      `rss=${rssMb}MB/heap=${heapMb}MB`,
      `mcp=${mcpStatus}${gatewayToMcpMs !== null ? `(${gatewayToMcpMs}ms)` : ''}`,
      `model=${modelLabel}`,
    ].join(', ');

    const body = {
      nodeId: 'agentic_gateway',
      role: 'gateway',
      rssMb,
      heapMb,
      cpuPercent,
      mcpToolsCount,
      activeStreams,
      engineOnline,
      mcpOnline: mcpProbe.online,
      activeModel,
      vramMb,
      queueDepth,
      slotsBusy,
      slotsTotal,
      tokPerSec,
      gatewayToControlPlaneMs,
      gatewayToEngineMs,
      gatewayToRedisMs,
      gatewayToMcpMs,
      latencies: {
        gatewayToControlPlaneMs,
        gatewayToEngineMs,
        gatewayToRedisMs,
        gatewayToMcpMs,
      },
      serviceReason,
    };

    const headers = { 'Content-Type': 'application/json', Connection: 'close' };
    if (token) {
      headers['X-Internal-Secret'] = token;
      headers['x-service-token'] = token;
    }

    const postHeartbeat = async (payload) => {
      const resp = await fetchClient(`${cpBase}/api/servers/heartbeat`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000),
      });
      try { await resp?.body?.cancel?.(); } catch { /* ignore body cancel errors */ }
      return resp;
    };

    const tPost = Date.now();
    try {
      await postHeartbeat(body);
      lastControlPlaneMs = Date.now() - tPost;
    } catch (err) {
      console.warn('[SecurityGuard] Heartbeat al Control Plane falló:', err?.message || err);
    }

    if (engProbe.ok) {
      try {
        await postHeartbeat({
          nodeId: 'relic_engine_local',
          name: 'RELIC Engine Local',
          role: 'engine',
          baseUrl: engBase,
          region: 'local',
          maxConcurrency: 4,
          engineOnline: true,
          activeModel,
          vramMb,
          queueDepth,
          slotsBusy,
          slotsTotal,
          tokPerSec,
          latencyMs: engProbe.latencyMs,
        });
      } catch (err) {
        console.warn('[SecurityGuard] Heartbeat relic_engine_local al Control Plane falló:', err?.message || err);
      }
    }
  };

  const timer = setInterval(sendHeartbeat, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();

  return {
    stop() {
      stopped = true;
      clearInterval(timer);
    },
    sendHeartbeat,
  };
}
