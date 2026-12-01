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
}
