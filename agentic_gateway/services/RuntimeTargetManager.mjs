// Simple Domain — Dynamic Local <-> Cloud Runtime Target Manager (SRP)
// Persists gateway routing state in models/gateway_runtime.json and engine config in models/runtime.json.
import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import { buildPrefixWarmupRequest, TOOL_PROFILE } from './chat/toolCallHelpers.mjs';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ALLOWED_COMPOSE_PROFILES = new Set(['local-cpu', 'cloud-cluster', 'microvm-kvm']);
export const ALLOWED_MODES = new Set(['local', 'hybrid', 'cloud']);
export const ALLOWED_STRATEGIES = new Set(['remote-cluster', 'docker-compose']);

const DEFAULT_GATEWAY_RUNTIME = {
  mode: 'local',
  localUrl: process.env.RELIC_SERVER_URL || 'http://127.0.0.1:8080',
  cloud: {
    strategy: 'remote-cluster',
    endpoint: 'http://127.0.0.1:8082',
    endpoints: [],
    apiKeyRef: 'RELIC_CLOUD_API_KEY',
    composeProfile: 'cloud-cluster',
    fallbackToLocal: true,
    active: false,
  },
};

const DEFAULT_ENGINE_RUNTIME_CONFIG = {
  profile: 'balanced',
  backend: 'cpu',
  threads: 0,
  spin_wait_us: 200,
  prefix_cache_enabled: true,
  kv_quant: 'q8_0',
  speculative_enabled: true,
  speculative_k: 4,
  sam_enabled: true,
  deterministic_strict: false,
  sandbox_tier: 'off',
  sandbox_timeout_ms: 5000,
  sandbox_max_memory_mb: 128,
  sandbox_allow_network: false,
  toolbox_dir: 'tools/sandbox_pack',
  python_pack_path: '',
  fabric_mode: 'standalone',
  fabric_transport: 'http',
  fabric_endpoint: '',
};

const CLOUD_MAX_FAILURES = 3;
const CLOUD_CIRCUIT_OPEN_MS = 15000;

function normalizeBaseUrl(rawUrl, fallback = process.env.RELIC_SERVER_URL || 'http://127.0.0.1:8080') {
  const cleaned = String(rawUrl || fallback)
    .trim()
    .replace(/\/v1\/chat\/completions\/?$/i, '')
    .replace(/\/+$/, '');
  return cleaned || fallback;
}

function validateHttpUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    const err = new Error('Endpoint URL inválida.');
    err.httpStatus = 400;
    err.code = 'ERR_INVALID_ENDPOINT';
    throw err;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    const err = new Error('Endpoint URL debe usar protocolo http:// o https://.');
    err.httpStatus = 400;
    err.code = 'ERR_INVALID_PROTOCOL';
    throw err;
  }
  return parsed;
}

function validateApiKeyRef(ref) {
  if (!ref) return '';
  const cleaned = String(ref).trim();
  if (!/^[A-Z_][A-Z0-9_]{0,63}$/.test(cleaned)) {
    const err = new Error('apiKeyRef debe ser un nombre de variable de entorno válido (ej. RELIC_CLOUD_API_KEY).');
    err.httpStatus = 400;
    err.code = 'ERR_INVALID_API_KEY_REF';
    throw err;
  }
  return cleaned;
}

export class RuntimeTargetManager {
  constructor({
    relicProjectRoot,
    modelsDir,
    composeDir,
    localUrl,
    controlPlaneUrl,
    fetchImpl = globalThis.fetch,
    execFileImpl = execFileAsync,
    autoPrefixWarmup = true,
    harnessPackLoader = null,
    modelSettingsProvider = null,
  } = {}) {
    this.relicProjectRoot = path.resolve(
      relicProjectRoot || process.env.RELIC_PROJECT_ROOT || path.resolve(__dirname, '..', '..', '..', 'RELIC-project')
    );
    this.modelsDir = path.resolve(
      modelsDir || process.env.RELIC_MODELS_DIR || path.join(this.relicProjectRoot, 'models')
    );
    this.composeDir = path.resolve(composeDir || path.resolve(__dirname, '..', '..'));
    this.composeFile = path.join(this.composeDir, 'docker-compose.yml');
    this.statePath = path.join(this.modelsDir, 'gateway_runtime.json');
    this.engineConfigPath = path.join(this.modelsDir, 'runtime.json');
    this.controlPlaneUrl = normalizeBaseUrl(
      controlPlaneUrl || process.env.CONTROL_PLANE_URL,
      'http://127.0.0.1:4100'
    );
    this.fetchImpl = fetchImpl;
    this.execFileImpl = execFileImpl;

    this.state = {
      ...DEFAULT_GATEWAY_RUNTIME,
      localUrl: normalizeBaseUrl(localUrl || process.env.RELIC_SERVER_URL, DEFAULT_GATEWAY_RUNTIME.localUrl),
      cloud: { ...DEFAULT_GATEWAY_RUNTIME.cloud },
    };

    this.cloudFailures = 0;
    this.cloudCircuitOpenUntil = 0;
    this.nodeCircuitState = new Map();
    this._rrIndex = 0;
    this.harnessPackLoader = harnessPackLoader || null;
    this.modelSettingsProvider = typeof modelSettingsProvider === 'function' ? modelSettingsProvider : null;
    this._prefixWarmup = { inFlight: null, lastOkAt: 0, lastAttemptAt: 0, lastKey: null, lastError: null, timer: null, started: false };

    this._loadSync();
    // Auto-warmup solo si se habilita explícitamente por env (evita saturar CPU en arranque/health).
    const isTestRuntime = process.execArgv.includes('--test') || process.argv.includes('--test') || process.env.NODE_ENV === 'test';
    const envAutoWarmup = process.env.RELIC_AUTO_PREFIX_WARMUP === '1';
    if (autoPrefixWarmup && envAutoWarmup && fetchImpl === globalThis.fetch && !isTestRuntime) this._startPrefixWarmupMonitor();
  }

  _normalizeEndpointList(endpoint, endpoints) {
    const rawList = [];
    if (Array.isArray(endpoints)) {
      for (const item of endpoints) {
        if (typeof item === 'string' && item.trim()) rawList.push(normalizeBaseUrl(item, ''));
      }
    }
    if (typeof endpoint === 'string' && endpoint.trim()) {
      rawList.unshift(normalizeBaseUrl(endpoint, ''));
    }
    return [...new Set(rawList.filter(Boolean))];
  }

  _loadSync() {
    try {
      if (!fs.existsSync(this.statePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.statePath, 'utf8'));
      if (!raw || typeof raw !== 'object') return;
      const mode = ALLOWED_MODES.has(raw.mode) ? raw.mode : 'local';
      const cloudRaw = raw.cloud && typeof raw.cloud === 'object' ? raw.cloud : {};
      const primaryEndpoint = normalizeBaseUrl(cloudRaw.endpoint, DEFAULT_GATEWAY_RUNTIME.cloud.endpoint);
      const endpoints = this._normalizeEndpointList(primaryEndpoint, cloudRaw.endpoints);
      this.state = {
        mode,
        localUrl: normalizeBaseUrl(raw.localUrl || this.state.localUrl, this.state.localUrl),
        cloud: {
          strategy: ALLOWED_STRATEGIES.has(cloudRaw.strategy) ? cloudRaw.strategy : 'remote-cluster',
          endpoint: endpoints[0] || primaryEndpoint,
          endpoints,
          apiKeyRef: typeof cloudRaw.apiKeyRef === 'string' ? cloudRaw.apiKeyRef : DEFAULT_GATEWAY_RUNTIME.cloud.apiKeyRef,
          composeProfile: ALLOWED_COMPOSE_PROFILES.has(cloudRaw.composeProfile)
            ? cloudRaw.composeProfile
            : 'cloud-cluster',
          fallbackToLocal: cloudRaw.fallbackToLocal !== undefined ? Boolean(cloudRaw.fallbackToLocal) : true,
          active: Boolean(cloudRaw.active),
        },
      };
    } catch (err) {
      console.warn('[RuntimeTargetManager] gateway_runtime.json ilegible, usando defaults:', err.message);
    }
  }

  async persistState() {
    await fsp.mkdir(this.modelsDir, { recursive: true });
    const tmp = `${this.statePath}.tmp`;
    const payload = {
      ...this.state,
      updatedAt: new Date().toISOString(),
    };
    await fsp.writeFile(tmp, JSON.stringify(payload, null, 2), 'utf8');
    await fsp.rename(tmp, this.statePath);
    return payload;
  }

  isCloudCircuitOpen() {
    if (this.cloudFailures >= CLOUD_MAX_FAILURES) {
      if (Date.now() > this.cloudCircuitOpenUntil) {
        this.cloudFailures = 0;
        return false;
      }
      return true;
    }
    return false;
  }

  getCloudEndpoints() {
    return this._normalizeEndpointList(this.state.cloud.endpoint, this.state.cloud.endpoints);
  }

  _isNodeCircuitOpen(url) {
    const entry = this.nodeCircuitState.get(url);
    if (!entry || entry.failures < CLOUD_MAX_FAILURES) return false;
    if (Date.now() > entry.openUntil) {
      entry.failures = 0;
      entry.openUntil = 0;
      return false;
    }
    return true;
  }

  recordCloudFailure(nodeUrl = null) {
    if (nodeUrl) {
      const key = normalizeBaseUrl(nodeUrl, '');
      const prev = this.nodeCircuitState.get(key) || { failures: 0, openUntil: 0 };
      prev.failures += 1;
      if (prev.failures >= CLOUD_MAX_FAILURES) {
        prev.openUntil = Date.now() + CLOUD_CIRCUIT_OPEN_MS;
      }
      this.nodeCircuitState.set(key, prev);
    }
    this.cloudFailures += 1;
    if (this.cloudFailures >= CLOUD_MAX_FAILURES) {
      this.cloudCircuitOpenUntil = Date.now() + CLOUD_CIRCUIT_OPEN_MS;
      console.warn(
        `[RuntimeTargetManager] Cloud circuit OPEN (${CLOUD_CIRCUIT_OPEN_MS}ms). Fallback local=${this.state.cloud.fallbackToLocal}`
      );
    }
  }

  recordCloudSuccess(nodeUrl = null) {
    if (nodeUrl) {
      const key = normalizeBaseUrl(nodeUrl, '');
      this.nodeCircuitState.set(key, { failures: 0, openUntil: 0 });
    }
    this.cloudFailures = 0;
    this.cloudCircuitOpenUntil = 0;
  }

  isUsingCloud() {
    const endpoints = this.getCloudEndpoints();
    if (this.state.mode === 'local' || !this.state.cloud.active || endpoints.length === 0) {
      return false;
    }
    const healthyNodes = endpoints.filter((u) => !this._isNodeCircuitOpen(u));
    if (healthyNodes.length === 0 && this.state.cloud.fallbackToLocal) {
      return false;
    }
    if (this.isCloudCircuitOpen() && healthyNodes.length === 0 && this.state.cloud.fallbackToLocal) {
      return false;
    }
    return true;
  }

  getActiveEngineUrl(affinityKey = null) {
    if (this.isUsingCloud()) {
      const endpoints = this.getCloudEndpoints();
      const candidates = endpoints.filter((u) => !this._isNodeCircuitOpen(u));
      const pool = candidates.length > 0 ? candidates : endpoints;
      if (pool.length === 1) return pool[0];
      if (affinityKey) {
        let hash = 2166136261;
        const s = String(affinityKey);
        for (let i = 0; i < s.length; i++) {
          hash ^= s.charCodeAt(i);
          hash = Math.imul(hash, 16777619);
        }
        return pool[Math.abs(hash) % pool.length];
      }
      const chosen = pool[this._rrIndex % pool.length];
      this._rrIndex = (this._rrIndex + 1) % pool.length;
      return chosen;
    }
    return normalizeBaseUrl(this.state.localUrl, process.env.RELIC_SERVER_URL || 'http://127.0.0.1:8080');
  }

  getActiveChatUrl(affinityKey = null) {
    return `${this.getActiveEngineUrl(affinityKey)}/v1/chat/completions`;
  }

  getLocalEngineUrl() {
    return normalizeBaseUrl(this.state.localUrl, process.env.RELIC_SERVER_URL || 'http://127.0.0.1:8080');
  }

  getCloudAuthHeaders(apiKeyRef = this.state.cloud.apiKeyRef) {
    if (!apiKeyRef) return {};
    const token = process.env[apiKeyRef];
    if (!token || !String(token).trim()) return {};
    return { Authorization: `Bearer ${String(token).trim()}` };
  }

  getActiveAuthHeaders() {
    return this.isUsingCloud() ? this.getCloudAuthHeaders() : {};
  }

  _getPrefixWarmupKey(baseUrl, modelSettings = {}, harnessPack = null, profile = TOOL_PROFILE.CHAT_NO_TOOLS) {
    const hp = harnessPack || this.harnessPackLoader?.getActivePack?.() || null;
    const hpId = hp?.meta?.id || hp?.id || hp?.name || 'no-pack';
    const modelId = String(modelSettings?.modelId || modelSettings?.activeModelId || '');
    return `${normalizeBaseUrl(baseUrl)}|${hpId}|${modelId}|${profile}`;
  }

  async warmImmutablePrefix({
    baseUrl = null,
    modelSettings = {},
    harnessPack = null,
    activeModelId = '',
    reason = 'manual',
    timeoutMs = 30000,
    toolProfile = TOOL_PROFILE.CHAT_NO_TOOLS,
    allTools = null,
    userRole = 'user',
  } = {}) {
    const targetBase = normalizeBaseUrl(baseUrl || this.getLocalEngineUrl(), this.getLocalEngineUrl());
    const hp = harnessPack || this.harnessPackLoader?.getActivePack?.() || null;
    const key = this._getPrefixWarmupKey(targetBase, { ...modelSettings, activeModelId }, hp, toolProfile);
    if (this._prefixWarmup.inFlight && this._prefixWarmup.lastKey === key) {
      return this._prefixWarmup.inFlight;
    }

    const payload = buildPrefixWarmupRequest({
      modelSettings,
      harnessPack: hp,
      activeModelId: activeModelId || modelSettings?.modelId || 'relic_core',
      toolProfile,
      allTools,
      userRole,
    });

    const run = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error('PREFIX_WARMUP_TIMEOUT')), timeoutMs);
      try {
        const res = await this.fetchImpl(`${targetBase}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        // Consumir body para no filtrar sockets; no bloquea flujo principal.
        try { await res.text(); } catch { /* noop */ }
        if (!res.ok) {
          const err = new Error(`PREFIX_WARMUP_HTTP_${res.status}`);
          this._prefixWarmup.lastError = err.message;
          console.warn(`[RuntimeTarget] prefix warmup failed (${reason}, ${toolProfile}): ${err.message}`);
          return { ok: false, status: res.status, reason, key, profile: toolProfile };
        }
        this._prefixWarmup.lastOkAt = Date.now();
        this._prefixWarmup.lastError = null;
        this._prefixWarmup.lastKey = key;
        console.info(`[RuntimeTarget] prefix warmup ok (${reason}, ${toolProfile})`);
        return { ok: true, status: res.status, reason, key, profile: toolProfile };
      } catch (err) {
        this._prefixWarmup.lastError = err?.message || String(err);
        console.warn(`[RuntimeTarget] prefix warmup error (${reason}, ${toolProfile}): ${this._prefixWarmup.lastError}`);
        return { ok: false, error: this._prefixWarmup.lastError, reason, key, profile: toolProfile };
      } finally {
        clearTimeout(timer);
        if (this._prefixWarmup.inFlight === run) this._prefixWarmup.inFlight = null;
      }
    })();

    this._prefixWarmup.inFlight = run;
    this._prefixWarmup.lastKey = key;
    return run;
  }

  scheduleImmutablePrefixWarmup(options = {}) {
    const baseUrl = normalizeBaseUrl(options.baseUrl || this.getLocalEngineUrl(), this.getLocalEngineUrl());
    const hp = options.harnessPack || this.harnessPackLoader?.getActivePack?.() || null;
    const keyBase = `${normalizeBaseUrl(baseUrl)}|${(hp?.meta?.id || hp?.id || hp?.name || 'no-pack')}|${String(options.activeModelId || options.modelSettings?.modelId || '')}`;
    const now = Date.now();
    const cooldownMs = Number(options.cooldownMs ?? 120000);
    const lastTs = Math.max(this._prefixWarmup.lastOkAt || 0, this._prefixWarmup.lastAttemptAt || 0);
    if (this._prefixWarmup.lastKeyBase === keyBase && lastTs && (now - lastTs) < cooldownMs) {
      return Promise.resolve({ ok: true, skipped: 'cooldown', keyBase });
    }
    if (this._prefixWarmup.inFlight && this._prefixWarmup.lastKeyBase === keyBase) return this._prefixWarmup.inFlight;

    const profiles = Array.isArray(options.profiles) && options.profiles.length > 0
      ? options.profiles
      : (process.env.RELIC_WARM_AGENT_TOOLS === '1'
          ? [TOOL_PROFILE.CHAT_NO_TOOLS, TOOL_PROFILE.AGENT_TOOLS]
          : [TOOL_PROFILE.CHAT_NO_TOOLS]);
    this._prefixWarmup.lastAttemptAt = now;
    const run = (async () => {
      const results = [];
      for (const profile of profiles) {
        results.push(await this.warmImmutablePrefix({ ...options, baseUrl, harnessPack: hp, toolProfile: profile }));
      }
      const ok = results.every(r => r && r.ok);
      if (ok) this._prefixWarmup.lastKeyBase = keyBase;
      return { ok, results, keyBase };
    })();

    this._prefixWarmup.inFlight = run;
    this._prefixWarmup.lastKeyBase = keyBase;
    Promise.resolve(run).catch(() => {});
    return run;
  }

  _startPrefixWarmupMonitor() {
    if (this._prefixWarmup.started) return;
    this._prefixWarmup.started = true;
    const tick = async () => {
      try {
        const localUrl = this.getLocalEngineUrl();
        const health = await this.probeHealth(localUrl, { timeoutMs: 1500 });
        if (health?.online) {
          const warmed = health?.data?.warmed_up === true || health?.data?.warmed === true;
          const ageMs = Date.now() - (this._prefixWarmup.lastOkAt || 0);
          // Warmup al arrancar y también cuando engine ya está warmed (prefijo != warmup de engine).
          if (!this._prefixWarmup.lastOkAt || !warmed || ageMs > 10 * 60 * 1000) {
            let modelSettings = {};
            let activeModelId = health?.data?.active_model || '';
            try {
              const provided = this.modelSettingsProvider ? await this.modelSettingsProvider() : null;
              if (provided && typeof provided === 'object') {
                modelSettings = provided.modelSettings && typeof provided.modelSettings === 'object' ? provided.modelSettings : provided;
                activeModelId = provided.activeModelId || modelSettings?.activeModelId || modelSettings?.modelId || activeModelId;
              }
            } catch { /* fallback a defaults */ }
            this.scheduleImmutablePrefixWarmup({
              baseUrl: localUrl,
              reason: !warmed ? 'health-not-warmed' : (!this._prefixWarmup.lastOkAt ? 'health-online-first' : 'periodic'),
              activeModelId,
              modelSettings,
              harnessPack: this.harnessPackLoader?.getActivePack?.() || null,
            });
          }
        }
      } catch {
        // silencioso
      }
    };

    // Disparo inmediato no bloqueante (arranque).
    setTimeout(() => { tick().catch(() => {}); }, 0).unref?.();
    this._prefixWarmup.timer = setInterval(() => { tick().catch(() => {}); }, 15000);
    this._prefixWarmup.timer.unref?.();
  }

  stopPrefixWarmupMonitor() {
    if (this._prefixWarmup?.timer) {
      clearInterval(this._prefixWarmup.timer);
      this._prefixWarmup.timer = null;
    }
  }

  async probeHealth(baseUrl, { headers = {}, timeoutMs = 2500 } = {}) {
    const target = `${normalizeBaseUrl(baseUrl)}/health`;
    const t0 = Date.now();
    try {
      const res = await this.fetchImpl(target, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const latencyMs = Date.now() - t0;
      if (!res.ok) {
        return { online: false, status: res.status, latencyMs, data: null };
      }
      const data = await res.json().catch(() => ({}));

      // Warmup automático solo si RELIC_AUTO_PREFIX_WARMUP=1 (evita saturar CPU en health checks).
      if (process.env.RELIC_AUTO_PREFIX_WARMUP === '1') {
        try {
          const normalized = normalizeBaseUrl(baseUrl);
          const isLocal = normalized === this.getLocalEngineUrl();
          const warmed = data?.warmed_up === true || data?.warmed === true;
          const activeModelId = data?.active_model || '';
          if (isLocal && !warmed) {
            this.scheduleImmutablePrefixWarmup({
              baseUrl: normalized,
              reason: 'probeHealth-not-warmed',
              activeModelId,
              harnessPack: this.harnessPackLoader?.getActivePack?.() || null,
            });
          } else if (isLocal && warmed && !this._prefixWarmup.lastOkAt) {
            this.scheduleImmutablePrefixWarmup({
              baseUrl: normalized,
              reason: 'probeHealth-warmed-engine',
              activeModelId,
              harnessPack: this.harnessPackLoader?.getActivePack?.() || null,
            });
          }
        } catch { /* silencioso */ }
      }

      return { online: true, status: res.status, latencyMs, data };
    } catch (err) {
      return { online: false, status: 0, latencyMs: Date.now() - t0, error: err.message, data: null };
    }
  }

  async readPersistedEngineConfig() {
    try {
      const raw = JSON.parse(await fsp.readFile(this.engineConfigPath, 'utf8'));
      return { ...DEFAULT_ENGINE_RUNTIME_CONFIG, ...(raw && typeof raw === 'object' ? raw : {}) };
    } catch {
      return { ...DEFAULT_ENGINE_RUNTIME_CONFIG };
    }
  }

  async fetchActiveEngineConfig() {
    const baseUrl = this.getActiveEngineUrl();
    try {
      const res = await this.fetchImpl(`${baseUrl}/v1/runtime/config`, {
        headers: this.getActiveAuthHeaders(),
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && typeof data === 'object') {
          return { live: true, config: data };
        }
      }
    } catch {
      // Fallback to persisted file when engine is offline
    }
    const persisted = await this.readPersistedEngineConfig();
    return { live: false, config: persisted };
  }

  async updateEngineRuntimeConfig(patch = {}) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      const err = new Error('Payload de configuración inválido.');
      err.httpStatus = 400;
      throw err;
    }

    const current = await this.readPersistedEngineConfig();
    const merged = { ...current };
    for (const key of Object.keys(DEFAULT_ENGINE_RUNTIME_CONFIG)) {
      if (patch[key] !== undefined) {
        merged[key] = patch[key];
      }
    }

    await fsp.mkdir(this.modelsDir, { recursive: true });
    const tmp = `${this.engineConfigPath}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(merged, null, 2), 'utf8');
    await fsp.rename(tmp, this.engineConfigPath);

    let engineApplied = false;
    let requiresReload = false;
    let engineResponse = null;

    const baseUrl = this.getActiveEngineUrl();
    try {
      const res = await this.fetchImpl(`${baseUrl}/v1/runtime/config`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...this.getActiveAuthHeaders(),
        },
        body: JSON.stringify(patch),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        engineResponse = await res.json().catch(() => null);
        engineApplied = true;
        requiresReload = Boolean(engineResponse?.requires_reload);
      } else if (res.status !== 404) {
        const errBody = await res.json().catch(() => ({}));
        const err = new Error(errBody?.error?.message || `Motor RELIC rechazó PATCH /v1/runtime/config (HTTP ${res.status})`);
        err.httpStatus = res.status;
        throw err;
      }
    } catch (err) {
      if (err.httpStatus) throw err;
      console.warn('[RuntimeTargetManager] Motor offline; configuración guardada en models/runtime.json:', err.message);
    }

    return {
      ok: true,
      engineApplied,
      requiresReload,
      activeEngineUrl: baseUrl,
      config: engineResponse?.config || engineResponse || merged,
    };
  }

  async getRuntimeStatus() {
    const localUrl = this.getLocalEngineUrl();
    const cloudUrl = this.state.cloud.endpoint;
    const [localHealth, cloudHealth, engineCfg] = await Promise.all([
      this.probeHealth(localUrl),
      cloudUrl ? this.probeHealth(cloudUrl, { headers: this.getCloudAuthHeaders() }) : Promise.resolve(null),
      this.fetchActiveEngineConfig(),
    ]);

    return {
      mode: this.state.mode,
      activeTarget: this.isUsingCloud() ? 'cloud' : 'local',
      activeEngineUrl: this.getActiveEngineUrl(),
      localUrl,
      cloud: {
        ...this.state.cloud,
        circuitOpen: this.isCloudCircuitOpen(),
        failures: this.cloudFailures,
      },
      health: {
        local: localHealth,
        cloud: cloudHealth,
      },
      engineConfigLive: engineCfg.live,
      engineConfig: engineCfg.config,
    };
  }

  async _authorizeCloudAction(authHeader, { strategy, endpoint }) {
    if (!authHeader || !String(authHeader).startsWith('Bearer ')) {
      const err = new Error('Se requiere autenticación Bearer JWT del Control Plane para activar modo nube.');
      err.httpStatus = 401;
      err.code = 'ERR_UNAUTHORIZED';
      throw err;
    }

    let meRes;
    try {
      meRes = await this.fetchImpl(`${this.controlPlaneUrl}/api/auth/me`, {
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(4000),
      });
    } catch (err) {
      const wrap = new Error(`Control Plane inaccesible (${this.controlPlaneUrl}): ${err.message}`);
      wrap.httpStatus = 503;
      wrap.code = 'ERR_CONTROL_PLANE_UNREACHABLE';
      throw wrap;
    }

    if (!meRes.ok) {
      const err = new Error('Token JWT inválido o expirado en Control Plane.');
      err.httpStatus = 401;
      err.code = 'ERR_INVALID_TOKEN';
      throw err;
    }

    const meData = await meRes.json().catch(() => ({}));
    const user = meData?.user || meData;
    const role = String(user?.role || '').toLowerCase();
    const cloudAccess = Boolean(user?.cloudAccess);

    // Consultar política cloud en Control Plane (si está disponible)
    let policy = {
      allowDockerCompose: true,
      allowedRemoteHosts: [],
    };
    try {
      const polRes = await this.fetchImpl(`${this.controlPlaneUrl}/api/admin/cloud/policy`, {
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(3000),
      });
      if (polRes.ok) {
        const polData = await polRes.json().catch(() => null);
        if (polData && typeof polData === 'object') {
          policy = {
            allowDockerCompose: polData.allowDockerCompose !== undefined ? Boolean(polData.allowDockerCompose) : true,
            allowedRemoteHosts: Array.isArray(polData.allowedRemoteHosts) ? polData.allowedRemoteHosts.map((h) => String(h).toLowerCase()) : [],
          };
        }
      }
    } catch {
      // Si el usuario no es admin o la ruta no responde, aplicar defaults seguros
    }

    const isAdmin = role === 'admin';
    if (!isAdmin && !cloudAccess) {
      const err = new Error('Tu cuenta no tiene permiso para activar el modo nube. Solicita acceso al administrador.');
      err.httpStatus = 403;
      err.code = 'ERR_CLOUD_ACCESS_FORBIDDEN';
      throw err;
    }

    if (strategy === 'docker-compose' && !policy.allowDockerCompose) {
      const err = new Error('La estrategia docker-compose está deshabilitada por política del Control Plane.');
      err.httpStatus = 403;
      err.code = 'ERR_DOCKER_COMPOSE_FORBIDDEN';
      throw err;
    }

    if (strategy === 'remote-cluster' && policy.allowedRemoteHosts.length > 0 && endpoint) {
      const host = validateHttpUrl(endpoint).hostname.toLowerCase();
      if (!policy.allowedRemoteHosts.includes(host)) {
        const err = new Error(`Host remoto "${host}" no está en allowedRemoteHosts del Control Plane.`);
        err.httpStatus = 403;
        err.code = 'ERR_REMOTE_HOST_FORBIDDEN';
        throw err;
      }
    }

    return { user, policy };
  }

  async _waitForHealth(baseUrl, { headers = {}, maxWaitMs = 20000, intervalMs = 1000 } = {}) {
    const deadline = Date.now() + maxWaitMs;
    let lastProbe = null;
    while (Date.now() < deadline) {
      lastProbe = await this.probeHealth(baseUrl, { headers, timeoutMs: 2000 });
      if (lastProbe.online) return lastProbe;
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    return lastProbe || { online: false, error: 'Health timeout' };
  }

  async activateCloud(options = {}, { authHeader } = {}) {
    const strategy = options.strategy || this.state.cloud.strategy || 'remote-cluster';
    if (!ALLOWED_STRATEGIES.has(strategy)) {
      const err = new Error(`Estrategia cloud inválida: "${strategy}". Usa "remote-cluster" o "docker-compose".`);
      err.httpStatus = 400;
      throw err;
    }

    const mode = ALLOWED_MODES.has(options.mode) && options.mode !== 'local' ? options.mode : 'cloud';
    const composeProfile = options.composeProfile || this.state.cloud.composeProfile || 'cloud-cluster';
    if (!ALLOWED_COMPOSE_PROFILES.has(composeProfile)) {
      const err = new Error(
        `Perfil docker-compose no permitido: "${composeProfile}". Permitidos: ${[...ALLOWED_COMPOSE_PROFILES].join(', ')}.`
      );
      err.httpStatus = 400;
      err.code = 'ERR_INVALID_COMPOSE_PROFILE';
      throw err;
    }

    const endpoints = this._normalizeEndpointList(
      options.endpoint || this.state.cloud.endpoint || 'http://127.0.0.1:8082',
      options.endpoints !== undefined ? options.endpoints : this.state.cloud.endpoints
    );
    const endpoint = endpoints[0] || normalizeBaseUrl(options.endpoint || this.state.cloud.endpoint, 'http://127.0.0.1:8082');
    for (const ep of endpoints.length > 0 ? endpoints : [endpoint]) {
      validateHttpUrl(ep);
    }
    const apiKeyRef = validateApiKeyRef(
      options.apiKeyRef !== undefined ? options.apiKeyRef : this.state.cloud.apiKeyRef
    );
    const fallbackToLocal =
      options.fallbackToLocal !== undefined ? Boolean(options.fallbackToLocal) : this.state.cloud.fallbackToLocal;

    for (const ep of endpoints.length > 0 ? endpoints : [endpoint]) {
      await this._authorizeCloudAction(authHeader, { strategy, endpoint: ep });
    }

    if (strategy === 'docker-compose') {
      try {
        await this.execFileImpl('docker', ['compose', 'version'], {
          cwd: this.composeDir,
          timeout: 8000,
          windowsHide: true,
        });
      } catch (err) {
        const wrap = new Error(`Docker Compose no está disponible en este host: ${err.message}`);
        wrap.httpStatus = 503;
        wrap.code = 'ERR_DOCKER_UNAVAILABLE';
        throw wrap;
      }

      try {
        await this.execFileImpl(
          'docker',
          ['compose', '-f', this.composeFile, '--profile', composeProfile, 'up', '-d'],
          {
            cwd: this.composeDir,
            timeout: 120000,
            windowsHide: true,
          }
        );
      } catch (err) {
        const wrap = new Error(`Error levantando perfil Docker "${composeProfile}": ${err.stderr || err.message}`);
        wrap.httpStatus = 502;
        wrap.code = 'ERR_DOCKER_UP_FAILED';
        throw wrap;
      }
    }

    const authHeaders = this.getCloudAuthHeaders(apiKeyRef);
    const targetList = endpoints.length > 0 ? endpoints : [endpoint];
    const probeResults = await Promise.all(
      targetList.map(async (ep) => ({
        endpoint: ep,
        health:
          strategy === 'docker-compose'
            ? await this._waitForHealth(ep, { headers: authHeaders, maxWaitMs: 25000 })
            : await this.probeHealth(ep, { headers: authHeaders, timeoutMs: 4000 }),
      }))
    );
    const firstHealthy = probeResults.find((r) => r.health.online);

    if (!firstHealthy) {
      const firstErr = probeResults[0]?.health;
      const err = new Error(
        `Ningún nodo cloud (${targetList.join(', ')}) respondió saludable: ${firstErr?.error || `HTTP ${firstErr?.status}`}`
      );
      err.httpStatus = 502;
      err.code = 'ERR_CLOUD_UNHEALTHY';
      throw err;
    }

    this.state = {
      ...this.state,
      mode,
      cloud: {
        strategy,
        endpoint: firstHealthy.endpoint,
        endpoints: targetList,
        apiKeyRef,
        composeProfile,
        fallbackToLocal,
        active: true,
      },
    };
    this.nodeCircuitState.clear();
    this.recordCloudSuccess();
    await this.persistState();

    return {
      ok: true,
      mode: this.state.mode,
      activeEngineUrl: this.getActiveEngineUrl(),
      cloud: this.state.cloud,
      health: firstHealthy.health,
      nodes: probeResults,
    };
  }

  async getFabricStatus() {
    const activeBase = this.getActiveEngineUrl();
    const endpoints = this.getCloudEndpoints();
    const authHeaders = this.getCloudAuthHeaders();

    const [engineFabric, nodeProbes] = await Promise.all([
      (async () => {
        try {
          const res = await this.fetchImpl(`${activeBase}/v1/fabric/status`, {
            headers: this.getActiveAuthHeaders(),
            signal: AbortSignal.timeout(3000),
          });
          if (!res.ok) return { online: false, status: res.status };
          return await res.json().catch(() => ({ online: true }));
        } catch (err) {
          return { online: false, error: err.message };
        }
      })(),
      Promise.all(
        endpoints.map(async (ep) => ({
          endpoint: ep,
          circuitOpen: this._isNodeCircuitOpen(ep),
          health: await this.probeHealth(ep, { headers: authHeaders, timeoutMs: 2000 }),
        }))
      ),
    ]);

    return {
      engine: engineFabric,
      gatewayCluster: {
        mode: this.state.mode,
        activeTarget: this.isUsingCloud() ? 'cloud' : 'local',
        activeEngineUrl: activeBase,
        totalCloudNodes: endpoints.length,
        healthyCloudNodes: nodeProbes.filter((n) => n.health.online).length,
        nodes: nodeProbes,
      },
    };
  }

  async proxyVerify(payload = {}) {
    const activeBase = this.getActiveEngineUrl();
    try {
      const res = await this.fetchImpl(`${activeBase}/v1/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...this.getActiveAuthHeaders(),
        },
        body: JSON.stringify(payload || {}),
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      return { status: res.status, data };
    } catch (err) {
      return {
        status: 503,
        data: { error: { code: 'ERR_VERIFY_PROXY_FAILED', message: `Motor RELIC inaccesible para /v1/verify: ${err.message}` } },
      };
    }
  }

  async deactivateCloud({ stopContainers = false } = {}) {
    const prevStrategy = this.state.cloud.strategy;
    const prevProfile = this.state.cloud.composeProfile;

    this.state = {
      ...this.state,
      mode: 'local',
      cloud: {
        ...this.state.cloud,
        active: false,
      },
    };
    this.recordCloudSuccess();
    await this.persistState();

    let stoppedContainers = false;
    if (stopContainers && prevStrategy === 'docker-compose' && ALLOWED_COMPOSE_PROFILES.has(prevProfile)) {
      try {
        await this.execFileImpl(
          'docker',
          ['compose', '-f', this.composeFile, '--profile', prevProfile, 'stop'],
          {
            cwd: this.composeDir,
            timeout: 30000,
            windowsHide: true,
          }
        );
        stoppedContainers = true;
      } catch (err) {
        console.warn(`[RuntimeTargetManager] No se pudo detener perfil Docker "${prevProfile}":`, err.message);
      }
    }

    return {
      ok: true,
      mode: this.state.mode,
      activeEngineUrl: this.getActiveEngineUrl(),
      stoppedContainers,
    };
  }
}
