// Simple Domain — Model Policy Guard
// Validación de modelo activo/habilitado, overrides por usuario y caché de Control Plane.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../../config.mjs';
import { relicFileExplorer } from '../fs/RelicFileExplorerService.mjs';
import { fetchActiveSkillsForChat } from '../skills/SkillSeederAndLoader.mjs';
import { applyHarnessToolPolicy, isHarnessPackCompatible } from '../harness/HarnessPackLoader.mjs';
import { detectModelOriginAndProvider } from '../models/modelOriginClassifier.mjs';

export function loadActiveModelContext() {
  try {
    const modelsDir = path.resolve(
      process.env.RELIC_MODELS_DIR || path.join(config.RELIC_PROJECT_ROOT || path.resolve(process.cwd(), '..', 'RELIC-project'), 'models')
    );
    const globalPath = path.join(modelsDir, 'global-settings.json');
    let globalSettings = {};
    if (fs.existsSync(globalPath)) {
      const rawGlobal = JSON.parse(fs.readFileSync(globalPath, 'utf8'));
      if (rawGlobal && typeof rawGlobal === 'object') globalSettings = rawGlobal;
    }

    const registryPath = path.join(modelsDir, 'registry.json');
    if (!fs.existsSync(registryPath)) return { modelId: 'default', settings: globalSettings };
    const reg = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    const activeModelId = reg?.activeModelId || 'default';
    const relFromModels = String(activeModelId).replace(/^models[\\/]/i, '');
    const slug = relFromModels.split(/[\\/]/)[0];
    const settingsPath = slug ? path.join(modelsDir, slug, 'settings.json') : null;
    if (settingsPath && fs.existsSync(settingsPath)) {
      const perModel = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      if (perModel && typeof perModel === 'object') {
        const useCustom = Boolean(perModel.useCustomSettings);
        const mergedPaths =
          useCustom && Array.isArray(perModel.allowedPaths) && perModel.allowedPaths.length > 0
            ? perModel.allowedPaths
            : Array.isArray(globalSettings.allowedPaths) && globalSettings.allowedPaths.length > 0
            ? globalSettings.allowedPaths
            : Array.isArray(perModel.allowedPaths)
            ? perModel.allowedPaths
            : [];
        const merged = useCustom
          ? { ...globalSettings, ...perModel, allowedPaths: mergedPaths }
          : { ...perModel, ...globalSettings, allowedPaths: mergedPaths };
        return { modelId: activeModelId, settings: merged };
      }
    }
    return { modelId: activeModelId, settings: globalSettings };
  } catch {
    return { modelId: 'default', settings: {} };
  }
}

const MAX_POLICY_CACHE_ENTRIES = 500;
const CONNECTORS_STATE_TTL_MS = 10_000;

function lruSet(map, key, value, maxEntries = MAX_POLICY_CACHE_ENTRIES) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

export class ModelPolicyGuard {
  constructor({
    runtimeTargetManager = null,
    modelsService = null,
    modelRegistryStore = null,
    fetchClient = globalThis.fetch,
    harnessPackLoader = null,
  } = {}) {
    this.runtimeTargetManager = runtimeTargetManager;
    this.modelsService = modelsService;
    this.modelRegistryStore = modelRegistryStore;
    this.fetchClient = fetchClient;
    this.harnessPackLoader = harnessPackLoader;
    this._userConfigCache = new Map();
    this._publishedModelsCache = new Map();
    this._quotaPreflightCache = new Map(); // key -> { result, expiresAt }
    this._skillsCache = new Map(); // key -> { data, expiresAt }
    this._connectorsStateCache = { data: null, expiresAt: 0 };
    this._authHashesByUserId = new Map(); // userId -> Set<authHash>
  }

  _getInternalSecret() {
    return String(
      process.env.CONTROL_PLANE_INTERNAL_SECRET
      || process.env.CONTROL_PLANE_SECRET
      || process.env.CONTROL_PLANE_SERVICE_TOKEN
      || config.CONTROL_PLANE_SERVICE_TOKEN
      || ''
    ).trim();
  }

  _getInternalHeaders(extra = {}) {
    const secret = this._getInternalSecret();
    return {
      ...extra,
      ...(secret ? { 'X-Internal-Secret': secret } : {}),
    };
  }

  async fetchConnectorsStateCached() {
    const now = Date.now();
    if (now < this._connectorsStateCache.expiresAt) {
      return this._connectorsStateCache.data;
    }
    const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
    try {
      const resp = await this.fetchClient(`${cpUrl}/api/internal/connectors/state`, {
        method: 'GET',
        headers: this._getInternalHeaders(),
        signal: AbortSignal.timeout(2500),
      });
      if (!resp || !resp.ok) {
        return null;
      }
      const raw = await resp.json();
      const state = raw?.connectors && typeof raw.connectors === 'object'
        ? raw.connectors
        : (raw && typeof raw === 'object' ? raw : null);
      this._connectorsStateCache = { data: state, expiresAt: now + CONNECTORS_STATE_TTL_MS };
      return state;
    } catch {
      return null;
    }
  }

  extractAuthContext(req, payload = {}) {
    const authHeader = req?.headers?.authorization || null;
    const userId = payload?.userId || payload?.user_id || req?.headers?.['x-user-id'] || null;
    return { authHeader, userId };
  }

  _authCacheKey(authHeader) {
    if (!authHeader || typeof authHeader !== 'string') return null;
    return crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 16);
  }

  registerUserAuthHash(userId, authHeader) {
    const cleanUserId = String(userId || '').trim();
    const key = this._authCacheKey(authHeader);
    if (!cleanUserId || !key) return;
    let hashes = this._authHashesByUserId.get(cleanUserId);
    if (!hashes) {
      hashes = new Set();
      lruSet(this._authHashesByUserId, cleanUserId, hashes, MAX_POLICY_CACHE_ENTRIES);
    }
    if (hashes.size >= 16) {
      const oldest = hashes.values().next().value;
      if (oldest) hashes.delete(oldest);
    }
    hashes.add(key);
  }

  clearCachesForAuthHash(key) {
    if (!key) return;
    this._userConfigCache.delete(key);
    this._publishedModelsCache.delete(key);
    for (const k of this._quotaPreflightCache.keys()) {
      if (k.includes(`:${key}:`)) this._quotaPreflightCache.delete(k);
    }
    for (const k of this._skillsCache.keys()) {
      if (k.startsWith(`${key}:`)) this._skillsCache.delete(k);
    }
  }

  clearCachesForAuth(authHeader) {
    this.clearCachesForAuthHash(this._authCacheKey(authHeader));
  }

  clearCachesForUser(userId) {
    const cleanUserId = String(userId || '').trim();
    if (!cleanUserId) return 0;
    const hashes = this._authHashesByUserId.get(cleanUserId);
    if (!hashes) return 0;
    for (const hash of hashes) {
      this.clearCachesForAuthHash(hash);
    }
    const count = hashes.size;
    this._authHashesByUserId.delete(cleanUserId);
    return count;
  }

  clearPolicyCaches() {
    this._publishedModelsCache.clear();
  }

  async fetchUserConfig(authHeader) {
    if (!authHeader || typeof authHeader !== 'string') return null;
    const cacheKey = this._authCacheKey(authHeader);
    const now = Date.now();
    const cached = this._userConfigCache.get(cacheKey);
    if (cached && now < cached.expiresAt) return cached.data;

    const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
    try {
      const resp = await this.fetchClient(`${cpUrl}/api/user/config`, {
        method: 'GET',
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(3000),
      });
      if (resp.status === 401 || resp.status === 403) {
        // Token invalid/revoked/inactive: evict stale positive cache and do not fail-open.
        this.clearCachesForAuth(authHeader);
        return { __authError: resp.status };
      }
      if (!resp.ok) return null;
      const data = await resp.json();
      const resolvedUid = data?.userId || data?.id || data?.user?.id || null;
      if (resolvedUid) this.registerUserAuthHash(resolvedUid, authHeader);
      lruSet(this._userConfigCache, cacheKey, { data, expiresAt: now + 10_000 }, MAX_POLICY_CACHE_ENTRIES);
      return data;
    } catch {
      return null;
    }
  }

  async fetchPublishedModels(authHeader) {
    if (!authHeader || typeof authHeader !== 'string') return null;
    const cacheKey = this._authCacheKey(authHeader);
    const now = Date.now();
    const cached = this._publishedModelsCache.get(cacheKey);
    if (cached && now < cached.expiresAt) return cached.data;

    const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
    try {
      const resp = await this.fetchClient(`${cpUrl}/api/models/published`, {
        method: 'GET',
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(3000),
      });
      if (resp.status === 401 || resp.status === 403) {
        // Token invalid/revoked: evict stale positive cache and do not fail-open.
        this.clearCachesForAuth(authHeader);
        return { __authError: resp.status, enabledModels: [] };
      }
      if (!resp.ok) return null;
      const raw = await resp.json();
      const rawList = Array.isArray(raw) ? raw : (raw?.enabledModels ?? raw?.models ?? []);
      const enabledModels = Array.isArray(rawList) ? rawList : [];
      const data = { enabledModels, raw };
      lruSet(this._publishedModelsCache, cacheKey, { data, expiresAt: now + 10_000 }, MAX_POLICY_CACHE_ENTRIES);
      return data;
    } catch {
      return null;
    }
  }

  async fetchActiveSkillsForChatCached({ authHeader, modelId }) {
    if (!authHeader || typeof authHeader !== 'string') return '';
    const authHash = crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 16);
    const cacheKey = `${authHash}:${String(modelId || 'default').toLowerCase()}`;
    const now = Date.now();
    const cached = this._skillsCache.get(cacheKey);
    if (cached && now < cached.expiresAt) return cached.data;

    const skillsBlock = await fetchActiveSkillsForChat({
      authHeader,
      modelId,
      fetchClient: this.fetchClient,
    });
    // Cache short TTL (15s) to reduce CP RTT on critical path; fail-open returns ''.
    lruSet(this._skillsCache, cacheKey, { data: skillsBlock || '', expiresAt: now + 15_000 }, MAX_POLICY_CACHE_ENTRIES);
    return skillsBlock || '';
  }

  async resolveActiveModelState() {
    const localCtx = loadActiveModelContext();
    let activeModelId = localCtx.modelId;
    const modelSettings = localCtx.settings || {};
    let installedCount = null;
    let engineOnline = false;

    if (this.modelsService && typeof this.modelsService.getOverview === 'function') {
      try {
        const overview = await this.modelsService.getOverview();
        const installed = Array.isArray(overview?.installed) ? overview.installed : [];
        installedCount = installed.length;
        engineOnline = Boolean(overview?.engine?.online);
        if (overview?.activeModelId) {
          activeModelId = overview.activeModelId;
        } else if (installedCount === 0 && !engineOnline) {
          activeModelId = null;
        }
      } catch {
        // Fallback to local registry context if overview fails
      }
    } else if (this.modelRegistryStore && typeof this.modelRegistryStore.readRegistry === 'function') {
      try {
        const reg = await this.modelRegistryStore.readRegistry();
        activeModelId = reg?.activeModelId || null;
      } catch {
        activeModelId = null;
      }
    }

    const usingCloud = Boolean(this.runtimeTargetManager?.isUsingCloud?.());
    const hasActiveModel =
      usingCloud ||
      (Boolean(activeModelId) &&
        activeModelId !== 'default' &&
        (installedCount === null || installedCount > 0 || engineOnline));

    return { activeModelId, modelSettings, hasActiveModel, usingCloud };
  }

  isModelInEnabledList(candidates, enabledModels) {
    if (!Array.isArray(enabledModels) || enabledModels.length === 0) return false;
    const allowed = new Set();
    for (const item of enabledModels) {
      const val = typeof item === 'string' ? item : (item?.modelId || item?.id || item?.slug || '');
      const norm = String(val || '').trim().toLowerCase();
      if (!norm) continue;
      allowed.add(norm);
      const slug = norm.replace(/^models[\\/]/i, '').split(/[\\/]/)[0];
      if (slug) allowed.add(slug);
    }
    for (const cand of candidates) {
      const norm = String(cand || '').trim().toLowerCase();
      if (!norm || norm === 'default') continue;
      if (allowed.has(norm)) return true;
      const slug = norm.replace(/^models[\\/]/i, '').split(/[\\/]/)[0];
      if (slug && allowed.has(slug)) return true;
    }
    return false;
  }

  async authorizeAndResolveSettings({ req, payload = {} }) {
    const { authHeader, userId } = this.extractAuthContext(req, payload);
    const { activeModelId, modelSettings, hasActiveModel } = await this.resolveActiveModelState();
    const effectiveSettings = { ...modelSettings };

    // Preflights CP independientes en paralelo (fail-open en cada fetch/cacheado).
    const targetModelId = payload.model || activeModelId;
    const [userCfgResult, skillsResult, pubResult, connectorsResult] = await Promise.allSettled([
      authHeader ? this.fetchUserConfig(authHeader) : Promise.resolve(null),
      authHeader
        ? this.fetchActiveSkillsForChatCached({ authHeader, modelId: targetModelId })
        : Promise.resolve(''),
      authHeader ? this.fetchPublishedModels(authHeader) : Promise.resolve(null),
      authHeader ? this.fetchConnectorsStateCached() : Promise.resolve(null),
    ]);
    const userCfg = userCfgResult.status === 'fulfilled' ? userCfgResult.value : null;
    const skillsBlock = skillsResult.status === 'fulfilled' ? (skillsResult.value || '') : '';
    const pubData = pubResult.status === 'fulfilled' ? pubResult.value : null;
    const connectorsState = connectorsResult.status === 'fulfilled' ? connectorsResult.value : null;
    if (connectorsState && typeof connectorsState === 'object') {
      effectiveSettings.connectorsState = connectorsState;
    }
    let userRole = null;

    // Auth definitivo: no fail-open ante 401/403 (token inválido/revocado/inactivo).
    const authErrorStatus = (userCfg && typeof userCfg === 'object' && userCfg.__authError)
      || (pubData && typeof pubData === 'object' && pubData.__authError)
      || null;
    if (authErrorStatus) {
      return {
        allowed: false,
        status: Number(authErrorStatus) === 403 ? 403 : 401,
        error: Number(authErrorStatus) === 403
          ? 'Cuenta inactiva o acceso denegado.'
          : 'Token inválido o expirado.',
      };
    }

    const reqRole = req?.gatewayUser?.role ? String(req.gatewayUser.role).toLowerCase() : null;
    let userSystemPromptOverride = '';
    if (userCfg && typeof userCfg === 'object') {
      const cfg = userCfg.config && typeof userCfg.config === 'object' ? userCfg.config : userCfg;
      if (cfg.enableRelicAgent !== undefined) {
        effectiveSettings.enableRelicAgent = Boolean(cfg.enableRelicAgent);
      }
      if (typeof cfg.systemPrompt === 'string' && cfg.systemPrompt.trim().length > 0) {
        userSystemPromptOverride = cfg.systemPrompt.trim();
        effectiveSettings.systemPrompt = userSystemPromptOverride; // compat
        effectiveSettings.userSystemPromptOverride = userSystemPromptOverride;
      }
      if (cfg.maxTokens !== undefined && cfg.maxTokens !== null && Number.isFinite(Number(cfg.maxTokens))) {
        effectiveSettings.maxTokens = Number(cfg.maxTokens);
      }
      const rawRole = userCfg.role || cfg.role || userCfg.user?.role || reqRole || null;
      userRole = rawRole ? String(rawRole).toLowerCase() : null;
    } else if (reqRole) {
      userRole = reqRole;
    }
    if (!userRole && authHeader) {
      try {
        const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
        const meResp = await fetch(`${cpUrl}/api/auth/me`, {
          method: 'GET',
          headers: { Authorization: authHeader, Connection: 'close' },
          signal: AbortSignal.timeout(2500),
        });
        if (meResp.ok) {
          const meData = await meResp.json().catch(() => ({}));
          const meRole = meData?.user?.role || meData?.role || null;
          if (meRole) userRole = String(meRole).toLowerCase();
        } else {
          try { await meResp.body?.cancel?.(); } catch { /* noop */ }
        }
      } catch { /* fail-safe to default 'user' role below */ }
    }
    const resolvedRole = userRole || 'user';
    const effectiveUserId = userId || userCfg?.userId || userCfg?.id || userCfg?.user?.id || null;
    if (effectiveUserId && authHeader) {
      this.registerUserAuthHash(effectiveUserId, authHeader);
    }
    if (resolvedRole !== 'admin') {
      effectiveSettings.cartridges = [];
      effectiveSettings.allowedPaths = effectiveUserId
        ? [await relicFileExplorer.ensureUserSandbox(effectiveUserId)]
        : [];
    }

    const requestedTarget = detectModelOriginAndProvider(payload?.model || activeModelId);
    const isCloudTarget = requestedTarget.origin === 'cloud';
    const shouldEnforceModelGate = !isCloudTarget && Boolean(authHeader || this.modelsService || this.modelRegistryStore);
    if (shouldEnforceModelGate) {
      if (!hasActiveModel) {
        return {
          allowed: false,
          status: 409,
          error: 'No hay ningún modelo activo o habilitado por el administrador.',
        };
      }
      if (authHeader && userRole !== 'admin') {
        const enabledModels = Array.isArray(pubData?.enabledModels) ? pubData.enabledModels : [];
        const modelAllowed =
          enabledModels.length > 0 &&
          this.isModelInEnabledList([payload.model, activeModelId], enabledModels);
        if (!modelAllowed) {
          return {
            allowed: false,
            status: 409,
            error: 'No hay ningún modelo activo o habilitado por el administrador.',
          };
        }
      }
    }

    const enableRelicAgent =
      payload.enableRelicAgent !== undefined
        ? Boolean(payload.enableRelicAgent)
        : Boolean(effectiveSettings.enableRelicAgent);

    let harnessPack = this.harnessPackLoader?.getActivePack?.() || null;
    if (harnessPack) {
      const compatible = isHarnessPackCompatible(harnessPack, {
        modelId: payload.model || activeModelId,
        modelFamily: effectiveSettings?.modelFamily || effectiveSettings?.model_family || null,
      });
      if (!compatible) {
        console.info?.(`[HarnessPack] Pack ${harnessPack.manifest?.id}@${harnessPack.manifest?.version} no compatible con modelo activo; fallback legacy.`);
        harnessPack = null;
      }
    }
    if (harnessPack) {
      effectiveSettings.harnessPack = {
        id: harnessPack.manifest.id,
        version: harnessPack.manifest.version,
        fingerprint: harnessPack.fingerprint,
        maxPackTokens: harnessPack.manifest.max_pack_tokens,
      };
      effectiveSettings.harnessPackImmutable = harnessPack.immutableBlock || null;
      effectiveSettings.harnessPackGuardrails = harnessPack.guardrails || {};
      effectiveSettings.harnessPackPlugins = harnessPack.pluginsMcp || {};
      effectiveSettings.harnessPackMemoryPolicy = harnessPack.memoryPolicy || {};
      effectiveSettings.harnessPackToolPolicy = {
        ...((harnessPack.guardrails && typeof harnessPack.guardrails === 'object') ? harnessPack.guardrails : {}),
        ...((harnessPack.pluginsMcp && typeof harnessPack.pluginsMcp === 'object') ? harnessPack.pluginsMcp : {}),
      };
    }

    // skillsBlock ya se obtuvo en paralelo (cacheado). CP incluye user_skill_overrides;
    // se mantiene como personalizacion de usuario (DESPUES del prefijo inmutable del pack).
    if (skillsBlock) {
      effectiveSettings.userSkillsPrompt = skillsBlock;
      effectiveSettings.skillsPrompt = skillsBlock; // compat
    }

    // Interseccion de politica de tools del pack (solo deniega, nunca habilita).
    if (harnessPack) {
      effectiveSettings.harnessToolPolicyEnforced = true;
    }

    return {
      allowed: true,
      authHeader,
      userId,
      userRole: userRole || 'user',
      activeModelId,
      targetOrigin: requestedTarget.origin,
      targetProvider: requestedTarget.provider,
      targetCredentialId: payload?.credentialId || null,
      effectiveSettings,
      enableRelicAgent,
      skillsBlock,
      harnessPackMeta: harnessPack ? { id: harnessPack.manifest.id, version: harnessPack.manifest.version, fingerprint: harnessPack.fingerprint } : null,
    };
  }

  /**
   * Verifica el límite opcional de tokens por usuario en Control Plane.
   * Sin límite asignado el Control Plane responde permitido (ilimitado).
   */
  async checkCloudQuota({ authHeader, maxTokens, modelId = 'default' } = {}) {
    if (!authHeader || typeof authHeader !== 'string') {
      return { allowed: true };
    }

    const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
    const estimatedMaxTokens = Number.isFinite(Number(maxTokens)) && Number(maxTokens) > 0
      ? Number(maxTokens)
      : 512;

    // Cache corto (snapshot) por usuario+maxTokens para reducir RTTs. Solo cacheamos ALLOW.
    // CP sigue siendo autoridad de cobro; en error/timeout mantenemos fallback fail-open.
    const authHash = crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 16);
    const quotaKey = `${cpUrl}:${authHash}:${String(modelId || 'default').toLowerCase()}:${estimatedMaxTokens}`;
    const now = Date.now();
    const cached = this._quotaPreflightCache.get(quotaKey);
    if (cached && now < cached.expiresAt) {
      return cached.result;
    }

    try {
      const resp = await this.fetchClient(`${cpUrl}/api/user/quota/check`, {
        method: 'POST',
        headers: this._getInternalHeaders({
          'Content-Type': 'application/json',
          Authorization: authHeader,
        }),
        body: JSON.stringify({ estimatedMaxTokens }),
        signal: AbortSignal.timeout(3000),
      });

      if (resp.status === 401 || resp.status === 403) {
        // AuthN/AuthZ definitivo: no cachear como allow y no fail-open.
        this.clearCachesForAuth(authHeader);
        this._quotaPreflightCache.delete(quotaKey);
        return {
          allowed: false,
          status: resp.status,
          error: resp.status === 403
            ? 'Cuenta inactiva o acceso denegado.'
            : 'Token inválido o expirado.',
        };
      }

      if (resp.status === 402) {
        this._quotaPreflightCache.delete(quotaKey);
        return {
          allowed: false,
          status: 402,
          error: 'Límite de tokens agotado o cuenta inactiva.',
        };
      }

      if (resp.status === 429) {
        this._quotaPreflightCache.delete(quotaKey);
        let errorMsg = 'Demasiadas solicitudes. Cuota temporalmente excedida.';
        try {
          const errBody = await resp.json();
          if (errBody && typeof errBody.error === 'string' && errBody.error.trim()) {
            errorMsg = errBody.error;
          } else if (errBody && typeof errBody.message === 'string' && errBody.message.trim()) {
            errorMsg = errBody.message;
          }
        } catch {
          // Mantener mensaje por defecto si el cuerpo 429 no es JSON
        }
        return {
          allowed: false,
          status: 429,
          error: errorMsg,
        };
      }

      if (!resp.ok) {
        // Fail-open solo para errores transitorios/infra (5xx, etc.), nunca para auth/quota denials.
        console.warn(`[ModelPolicyGuard] /api/user/quota/check respondió HTTP ${resp.status}`);
        return { allowed: true };
      }

      const okResult = { allowed: true };
      lruSet(this._quotaPreflightCache, quotaKey, { result: okResult, expiresAt: now + 8_000 }, 1000);
      return okResult;
    } catch (err) {
      console.warn(`[ModelPolicyGuard] Error verificando cuota cloud: ${err?.message || err}`);
      return { allowed: true };
    }
  }

  async callChatPreflight({ authHeader, maxTokens = 512, reserve = false, referenceId = null } = {}) {
    if (!authHeader || typeof authHeader !== 'string') return null;
    const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
    const qs = new URLSearchParams();
    qs.set('maxTokens', String(Math.max(1, Number(maxTokens) || 512)));
    if (reserve) {
      qs.set('reserve', 'true');
      if (referenceId) qs.set('referenceId', String(referenceId));
    }
    try {
      const resp = await this.fetchClient(`${cpUrl}/api/internal/chat-preflight?${qs.toString()}`, {
        method: 'GET',
        headers: this._getInternalHeaders({
          Authorization: authHeader,
        }),
        signal: AbortSignal.timeout(3000),
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch {
      return null;
    }
  }

  async settleQuotaReservation({ authHeader, referenceId, actualTokens = 0 } = {}) {
    if (!authHeader || typeof authHeader !== 'string' || !referenceId) return null;
    const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
    try {
      const resp = await this.fetchClient(`${cpUrl}/api/internal/quota/settle`, {
        method: 'POST',
        headers: this._getInternalHeaders({
          'Content-Type': 'application/json',
          Authorization: authHeader,
        }),
        body: JSON.stringify({
          referenceId: String(referenceId),
          actualTokens: Math.max(0, Number(actualTokens) || 0),
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch {
      return null;
    }
  }

  async consumeQuota({ authHeader, tokens = 0, modelId = 'default' } = {}) {
    if (!authHeader || typeof authHeader !== 'string') return null;
    const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
    try {
      const resp = await this.fetchClient(`${cpUrl}/api/user/quota/consume`, {
        method: 'POST',
        headers: this._getInternalHeaders({
          'Content-Type': 'application/json',
          Authorization: authHeader,
        }),
        body: JSON.stringify({ totalTokens: Math.max(0, Number(tokens) || 0), modelId }),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch {
      return null;
    }
  }
}
