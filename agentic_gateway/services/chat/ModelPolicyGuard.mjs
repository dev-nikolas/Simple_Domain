// Simple Domain — Model Policy Guard
// Validación de modelo activo/habilitado, overrides por usuario y caché de Control Plane.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../../config.mjs';
import { relicFileExplorer } from '../fs/RelicFileExplorerService.mjs';
import { fetchActiveSkillsForChat } from '../skills/SkillSeederAndLoader.mjs';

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
  } = {}) {
    this.runtimeTargetManager = runtimeTargetManager;
    this.modelsService = modelsService;
    this.modelRegistryStore = modelRegistryStore;
    this.fetchClient = fetchClient;
    this._userConfigCache = new Map();
    this._publishedModelsCache = new Map();
  }

  extractAuthContext(req, payload = {}) {
    const authHeader = req?.headers?.authorization || null;
    const userId = payload?.userId || payload?.user_id || req?.headers?.['x-user-id'] || null;
    return { authHeader, userId };
  }

  async fetchUserConfig(authHeader) {
    if (!authHeader || typeof authHeader !== 'string') return null;
    const cacheKey = crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 16);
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
    const cacheKey = crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 16);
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
    const userCfg = authHeader ? await this.fetchUserConfig(authHeader) : null;
    let userRole = null;

    if (userCfg && typeof userCfg === 'object') {
      const cfg = userCfg.config && typeof userCfg.config === 'object' ? userCfg.config : userCfg;
      if (cfg.enableRelicAgent !== undefined) {
        effectiveSettings.enableRelicAgent = Boolean(cfg.enableRelicAgent);
      }
      if (typeof cfg.systemPrompt === 'string' && cfg.systemPrompt.trim().length > 0) {
        effectiveSettings.systemPrompt = cfg.systemPrompt;
      }
      if (cfg.maxTokens !== undefined && cfg.maxTokens !== null && Number.isFinite(Number(cfg.maxTokens))) {
        effectiveSettings.maxTokens = Number(cfg.maxTokens);
      }
      const rawRole = userCfg.role || cfg.role || userCfg.user?.role || null;
      userRole = rawRole ? String(rawRole).toLowerCase() : null;
    }

    const resolvedRole = userRole || 'user';
    const effectiveUserId = userId || userCfg?.userId || userCfg?.id || userCfg?.user?.id || null;
    if (resolvedRole !== 'admin') {
      effectiveSettings.cartridges = [];
      effectiveSettings.allowedPaths = effectiveUserId
        ? [await relicFileExplorer.ensureUserSandbox(effectiveUserId)]
        : [];
    }

    const shouldEnforceModelGate = Boolean(authHeader || this.modelsService || this.modelRegistryStore);
    if (shouldEnforceModelGate) {
      if (!hasActiveModel) {
        return {
          allowed: false,
          status: 409,
          error: 'No hay ningún modelo activo o habilitado por el administrador.',
        };
      }
      if (authHeader && userRole !== 'admin') {
        const pubData = await this.fetchPublishedModels(authHeader);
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

    const skillsBlock = authHeader
      ? await fetchActiveSkillsForChat({
          authHeader,
          modelId: payload.model || activeModelId,
          fetchClient: this.fetchClient,
        })
      : '';
    if (skillsBlock) {
      effectiveSettings.skillsPrompt = skillsBlock;
    }

    return {
      allowed: true,
      authHeader,
      userId,
      userRole: userRole || 'user',
      activeModelId,
      effectiveSettings,
      enableRelicAgent,
      skillsBlock,
    };
  }

  /**
   * Verifica cuota de tokens en Control Plane cuando ENABLE_CLOUD_BILLING está activo.
   */
  async checkCloudQuota({ authHeader, maxTokens } = {}) {
    const cloudBillingEnabled = process.env.ENABLE_CLOUD_BILLING !== undefined
      ? String(process.env.ENABLE_CLOUD_BILLING).toLowerCase() === 'true'
      : Boolean(config.ENABLE_CLOUD_BILLING);

    if (!cloudBillingEnabled || !authHeader || typeof authHeader !== 'string') {
      return { allowed: true };
    }

    const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
    const estimatedMaxTokens = Number.isFinite(Number(maxTokens)) && Number(maxTokens) > 0
      ? Number(maxTokens)
      : 512;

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

      if (resp.status === 402) {
        return {
          allowed: false,
          status: 402,
          error: 'Cuota de tokens agotada o plan inactivo.',
        };
      }

      if (resp.status === 429) {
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
        console.warn(`[ModelPolicyGuard] /api/user/quota/check respondió HTTP ${resp.status}`);
        return { allowed: true };
      }

      return { allowed: true };
    } catch (err) {
      console.warn(`[ModelPolicyGuard] Error verificando cuota cloud: ${err?.message || err}`);
      return { allowed: true };
    }
  }
}
