// Simple Domain — Setup Preflight Service (PostgreSQL, Redis, Engine, Disk, Hardware)
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config.mjs';
import { RelicEngineClient } from '../models/engineClient.mjs';
import { detectHardwareProfile } from '../models/hardwareProfiler.mjs';

async function checkControlPlane(cpUrl, fetchImpl) {
  try {
    const res = await fetchImpl(`${cpUrl}/api/setup/status`, {
      method: 'GET',
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, error: `Control Plane HTTP ${res.status}` };
    }
    const data = await res.json();
    return {
      ok: true,
      initialized: Boolean(data?.initialized),
      requiresSetup: Boolean(data?.requiresSetup),
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Control Plane unreachable' };
  }
}

async function checkRedis(getRedisClientFn) {
  try {
    const client = getRedisClientFn ? await getRedisClientFn() : null;
    if (!client) {
      return { ok: false, configured: Boolean(config.REDIS_URL), error: 'Redis client unavailable' };
    }
    const pong = await Promise.race([
      client.ping(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Redis ping timeout')), 1500)),
    ]);
    return { ok: String(pong).toUpperCase() === 'PONG', status: String(pong) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Redis ping failed' };
  }
}

async function checkEngine(activeRuntimeManager, activeModelsService, fetchImpl) {
  try {
    const baseUrl = activeRuntimeManager?.getActiveEngineUrl?.() || config.RELIC_ENGINE_BASE_URL;
    const client = new RelicEngineClient(baseUrl, fetchImpl);
    const health = await client.getHealth();
    const online = Boolean(health?.online);
    const warmed = Boolean(health?.raw?.warmed_up ?? health?.raw?.engineWarmedUp ?? online);
    const activeModelId = activeModelsService?.getActiveModelId?.() || health?.raw?.activeModelId || null;
    return { ok: online, engineOnline: online, engineWarmedUp: online && warmed, activeModelId };
  } catch (err) {
    return { ok: false, engineOnline: false, engineWarmedUp: false, activeModelId: null, error: err?.message || 'Engine health failed' };
  }
}

async function checkDiskSpace(modelsDir) {
  const targetDir = path.resolve(modelsDir || process.cwd());
  try {
    await fs.mkdir(targetDir, { recursive: true });
    const stats = await fs.statfs(targetDir);
    const blockSize = Number(stats.bsize || stats.frsize || 4096);
    const diskFreeBytes = Number(stats.bavail || 0) * blockSize;
    const diskTotalBytes = Number(stats.blocks || 0) * blockSize;
    return { ok: true, path: targetDir, diskFreeBytes, diskTotalBytes };
  } catch (err) {
    return { ok: false, path: targetDir, diskFreeBytes: 0, diskTotalBytes: 0, error: err?.message || 'Disk statfs failed' };
  }
}

export async function runSetupPreflight({
  activeModelsService = null,
  activeRuntimeManager = null,
  fetchImpl = globalThis.fetch,
  getRedisClientFn = null,
} = {}) {
  const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
  const modelsDir = activeModelsService?.modelsDir || path.resolve(process.cwd(), 'models');

  const [postgres, redis, engine, disk] = await Promise.all([
    checkControlPlane(cpUrl, fetchImpl),
    checkRedis(getRedisClientFn),
    checkEngine(activeRuntimeManager, activeModelsService, fetchImpl),
    checkDiskSpace(modelsDir),
  ]);

  let hardware;
  try {
    hardware = { ok: true, profile: detectHardwareProfile() };
  } catch (err) {
    hardware = { ok: false, profile: null, error: err?.message || 'Hardware detection failed' };
  }

  return {
    postgres,
    redis,
    engine,
    engineOnline: engine.engineOnline,
    engineWarmedUp: engine.engineWarmedUp,
    activeModelId: engine.activeModelId,
    diskFreeBytes: disk.diskFreeBytes,
    diskTotalBytes: disk.diskTotalBytes,
    disk,
    hardware,
  };
}
