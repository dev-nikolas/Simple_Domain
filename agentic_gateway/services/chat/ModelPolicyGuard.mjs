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

  clearCachesForAuth(authHeader) {
    const key = this._authCacheKey(authHeader);
    if (!key) return;
    this._userConfigCache.delete(key);
    this._publishedModelsCache.delete(key);
    // Quota preflight keys are namespaced by authHash prefix; clear matching entries.
    for (const k of this._quotaPreflightCache.keys()) {
      if (k.includes(`:${key}:`)) this._quotaPreflightCache.delete(k);
    }
    for (const k of this._skillsCache.keys()) {
      if (k.startsWith(`${key}:`)) this._skillsCache.delete(k);
    }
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
      if (this._userConfigCache.size > 500) this._userConfigCache.clear();
      this._userConfigCache.set(cacheKey, { data, expiresAt: now + 10_000 });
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
      if (this._publishedModelsCache.size > 500) this._publishedModelsCache.clear();
      this._publishedModelsCache.set(cacheKey, { data, expiresAt: now + 10_000 });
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
    if (this._skillsCache.size > 500) this._skillsCache.clear();
    this._skillsCache.set(cacheKey, { data: skillsBlock || '', expiresAt: now + 15_000 });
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
    const [userCfgResult, skillsResult, pubResult] = await Promise.allSettled([
      authHeader ? this.fetchUserConfig(authHeader) : Promise.resolve(null),
      authHeader
        ? this.fetchActiveSkillsForChatCached({ authHeader, modelId: targetModelId })
        : Promise.resolve(''),
      authHeader ? this.fetchPublishedModels(authHeader) : Promise.resolve(null),
    ]);
    const userCfg = userCfgResult.status === 'fulfilled' ? userCfgResult.value : null;
    const skillsBlock = skillsResult.status === 'fulfilled' ? (skillsResult.value || '') : '';
    const pubData = pubResult.status === 'fulfilled' ? pubResult.value : null;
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
      const rawRole = userCfg.role || cfg.role || userCfg.user?.role || null;
      userRole = rawRole ? String(rawRole).toLowerCase() : null;
    }
    if (!userRole && authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      try {
        const parts = authHeader.slice(7).trim().split('.');
        if (parts.length >= 2) {
          const payloadPart = parts.length === 2 ? parts[0] : parts[1];
          const payloadJson = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
          const jwtRole = payloadJson?.role || payloadJson?.['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || null;
          if (jwtRole) userRole = String(jwtRole).toLowerCase();
        }
      } catch (jwtErr) {
        console.warn('[ModelPolicyGuard] Could not decode role from Bearer token:', jwtErr?.message || jwtErr);
      }
    }

    const resolvedRole = userRole || 'user';
    const effectiveUserId = userId || userCfg?.userId || userCfg?.id || userCfg?.user?.id || null;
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
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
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
      if (this._quotaPreflightCache.size > 1000) this._quotaPreflightCache.clear();
      this._quotaPreflightCache.set(quotaKey, { result: okResult, expiresAt: now + 8_000 });
      return okResult;
    } catch (err) {
      console.warn(`[ModelPolicyGuard] Error verificando cuota cloud: ${err?.message || err}`);
      return { allowed: true };
    }
  }
}
