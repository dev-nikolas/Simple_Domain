// Simple Domain — Model Registry & Per-Model Settings Store (SRP: persistencia en models/registry.json y models/<slug>/settings.json)
import fsp from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_MODEL_SETTINGS = {
  systemPrompt: '',
  enableRelicAgent: false,
  temperature: 0.3,
  maxTokens: 512,
  autoWarmup: false,
  useCustomSettings: false,
  cartridges: [],
  allowedPaths: [],
};

// Metadatos opcionales para catálogo/selección de especialistas (compat: todos opcionales).
export const DEFAULT_MODEL_META = {
  capabilities: [],
  tags: [],
  context_tokens: null,
  min_ram_mb: null,
  endpoint_ref: null,
  policy: {
    allowed_tools: [],
    local_only: false,
  },
};

export function normalizeModelMeta(input = {}, { slug = null } = {}) {
  const meta = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};
  const policyIn = (meta.policy && typeof meta.policy === 'object' && !Array.isArray(meta.policy)) ? meta.policy : {};
  const capabilities = Array.isArray(meta.capabilities)
    ? [...new Set(meta.capabilities.map((v) => String(v || '').trim()).filter(Boolean))]
    : [...DEFAULT_MODEL_META.capabilities];
  const tags = Array.isArray(meta.tags)
    ? [...new Set(meta.tags.map((v) => String(v || '').trim().toLowerCase()).filter(Boolean))]
    : [...DEFAULT_MODEL_META.tags];
  const contextTokensRaw = meta.context_tokens ?? meta.contextTokens;
  const context_tokens = Number.isFinite(Number(contextTokensRaw)) && Number(contextTokensRaw) > 0
    ? Math.floor(Number(contextTokensRaw))
    : null;
  const minRamRaw = meta.min_ram_mb ?? meta.minRamMb;
  const min_ram_mb = Number.isFinite(Number(minRamRaw)) && Number(minRamRaw) > 0
    ? Math.floor(Number(minRamRaw))
    : null;
  const endpoint_ref = typeof meta.endpoint_ref === 'string' && meta.endpoint_ref.trim()
    ? meta.endpoint_ref.trim()
    : (typeof meta.endpointRef === 'string' && meta.endpointRef.trim() ? meta.endpointRef.trim() : null);
  const allowed_tools = Array.isArray(policyIn.allowed_tools)
    ? [...new Set(policyIn.allowed_tools.map((v) => String(v || '').trim()).filter(Boolean))]
    : (Array.isArray(policyIn.allowedTools)
      ? [...new Set(policyIn.allowedTools.map((v) => String(v || '').trim()).filter(Boolean))]
      : [...DEFAULT_MODEL_META.policy.allowed_tools]);
  const local_only = policyIn.local_only !== undefined ? Boolean(policyIn.local_only)
    : (policyIn.localOnly !== undefined ? Boolean(policyIn.localOnly) : DEFAULT_MODEL_META.policy.local_only);

  const out = {
    ...(slug ? { slug: String(slug) } : {}),
    capabilities,
    tags,
    context_tokens,
    min_ram_mb,
    endpoint_ref,
    policy: { allowed_tools, local_only },
  };
  // Preserve unknown fields for forward-compat (non-destructive).
  for (const [k, v] of Object.entries(meta)) {
    if (!(k in out) && k !== 'contextTokens' && k !== 'minRamMb' && k !== 'endpointRef') {
      out[k] = v;
    }
  }
  return out;
}

export class ModelRegistryStore {
  constructor(modelsDir) {
    this.modelsDir = modelsDir;
    this.registryPath = path.join(modelsDir, 'registry.json');
  }

  async readRegistry() {
    try {
      return JSON.parse(await fsp.readFile(this.registryPath, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[ModelRegistryStore] registry.json ilegible:', err.message);
      return { activeModelId: 'models/relic_core.relic', activeDraftModelId: null };
    }
  }

  async writeRegistry(patch) {
    const cur = await this.readRegistry();
    const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    await fsp.mkdir(this.modelsDir, { recursive: true });
    await fsp.writeFile(this.registryPath, JSON.stringify(next, null, 2), 'utf8');
    return next;
  }

  _settingsFilePath(cleanSlug) {
    return cleanSlug === 'global'
      ? path.join(this.modelsDir, 'global-settings.json')
      : path.join(this.modelsDir, cleanSlug, 'settings.json');
  }

  async getModelSettings(slug) {
    const cleanSlug = String(slug || '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleanSlug) {
      const err = new Error('Slug de modelo inválido.');
      err.httpStatus = 400;
      throw err;
    }
    const settingsPath = this._settingsFilePath(cleanSlug);
    try {
      const raw = JSON.parse(await fsp.readFile(settingsPath, 'utf8'));
      return { slug: cleanSlug, ...DEFAULT_MODEL_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
    } catch {
      return { slug: cleanSlug, ...DEFAULT_MODEL_SETTINGS };
    }
  }

  async updateModelSettings(slug, patch = {}) {
    const current = await this.getModelSettings(slug);
    const next = {
      systemPrompt: typeof patch.systemPrompt === 'string' ? patch.systemPrompt.slice(0, 2000) : current.systemPrompt,
      enableRelicAgent: patch.enableRelicAgent !== undefined ? Boolean(patch.enableRelicAgent) : current.enableRelicAgent,
      temperature: patch.temperature !== undefined ? Math.max(0, Math.min(2, Number(patch.temperature) || 0)) : current.temperature,
      maxTokens: patch.maxTokens !== undefined ? Math.max(32, Math.min(4096, Number(patch.maxTokens) || 512)) : current.maxTokens,
      autoWarmup: patch.autoWarmup !== undefined ? Boolean(patch.autoWarmup) : current.autoWarmup,
      useCustomSettings: patch.useCustomSettings !== undefined ? Boolean(patch.useCustomSettings) : current.useCustomSettings,
      cartridges: Array.isArray(patch.cartridges) ? patch.cartridges.map(String) : current.cartridges,
      allowedPaths: Array.isArray(patch.allowedPaths)
        ? [...new Set(patch.allowedPaths.map((p) => String(p || '').trim()).filter(Boolean).map((p) => path.resolve(p)))].slice(0, 20)
        : current.allowedPaths,
      updatedAt: new Date().toISOString(),
    };
    const targetPath = this._settingsFilePath(current.slug);
    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await fsp.writeFile(targetPath, JSON.stringify(next, null, 2), 'utf8');
    return { slug: current.slug, ...next };
  }

  _metaFilePath(cleanSlug) {
    return path.join(this.modelsDir, cleanSlug, 'meta.json');
  }

  _cleanSlug(slug) {
    return String(slug || '').replace(/[^a-zA-Z0-9._-]/g, '');
  }

  async getModelMeta(slug) {
    const cleanSlug = this._cleanSlug(slug);
    if (!cleanSlug) {
      const err = new Error('Slug de modelo inválido.');
      err.httpStatus = 400;
      throw err;
    }
    // 1) per-model meta.json (preferred explicit source)
    try {
      const raw = JSON.parse(await fsp.readFile(this._metaFilePath(cleanSlug), 'utf8'));
      return normalizeModelMeta(raw && typeof raw === 'object' ? raw : {}, { slug: cleanSlug });
    } catch {
      // fallthrough
    }
    // 2) registry.models entry (catalog shape) — backward compatible
    try {
      const reg = await this.readRegistry();
      const models = Array.isArray(reg?.models) ? reg.models : [];
      const found = models.find((m) => {
        if (!m || typeof m !== 'object') return false;
        const id = String(m.id || m.slug || m.name || '');
        const idSlug = this._cleanSlug(id.replace(/^models[\\/]/i, '').split(/[\\/]/)[0]);
        return id === slug || idSlug === cleanSlug || m.slug === cleanSlug;
      });
      if (found) return normalizeModelMeta(found, { slug: cleanSlug });
    } catch {
      // ignore
    }
    // 3) default (no metadata declared)
    return normalizeModelMeta({}, { slug: cleanSlug });
  }

  async updateModelMeta(slug, patch = {}) {
    const cleanSlug = this._cleanSlug(slug);
    if (!cleanSlug) {
      const err = new Error('Slug de modelo inválido.');
      err.httpStatus = 400;
      throw err;
    }
    const current = await this.getModelMeta(cleanSlug);
    const patchObj = (patch && typeof patch === 'object' && !Array.isArray(patch)) ? patch : {};
    const merged = {
      ...current,
      ...patchObj,
      policy: {
        ...(current.policy || DEFAULT_MODEL_META.policy),
        ...((patchObj.policy && typeof patchObj.policy === 'object') ? patchObj.policy : {}),
      },
      updatedAt: new Date().toISOString(),
    };
    const next = normalizeModelMeta(merged, { slug: cleanSlug });
    const targetPath = this._metaFilePath(cleanSlug);
    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await fsp.writeFile(targetPath, JSON.stringify(next, null, 2), 'utf8');
    return next;
  }

  async listModelMetas() {
    const out = [];
    const seen = new Set();
    // registry.models entries (if any)
    try {
      const reg = await this.readRegistry();
      const models = Array.isArray(reg?.models) ? reg.models : [];
      for (const m of models) {
        if (!m || typeof m !== 'object') continue;
        const id = String(m.id || m.slug || m.name || '').trim();
        if (!id) continue;
        const slug = this._cleanSlug(id.replace(/^models[\\/]/i, '').split(/[\\/]/)[0]) || this._cleanSlug(id);
        if (!slug || seen.has(slug)) continue;
        seen.add(slug);
        out.push(normalizeModelMeta({ ...m, id }, { slug }));
      }
    } catch {
      // ignore
    }
    // meta.json files on disk
    try {
      const entries = await fsp.readdir(this.modelsDir, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isDirectory()) continue;
        const slug = this._cleanSlug(ent.name);
        if (!slug || seen.has(slug)) continue;
        try {
          const raw = JSON.parse(await fsp.readFile(this._metaFilePath(slug), 'utf8'));
          seen.add(slug);
          out.push(normalizeModelMeta(raw, { slug }));
        } catch {
          // no meta.json, skip
        }
      }
    } catch {
      // ignore
    }
    return out;
  }
}
