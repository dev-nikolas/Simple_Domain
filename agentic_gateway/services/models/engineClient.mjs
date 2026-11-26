// Simple Domain — RELIC Engine HTTP Client (SRP: comunicación HTTP con el motor RELIC para modelos y warmup)

export class RelicEngineClient {
  constructor(baseUrl, fetchImpl = globalThis.fetch) {
    this.baseUrl = String(baseUrl || 'http://127.0.0.1:8080').replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
  }

  async queryModels() {
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/v1/models`, {
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) return { online: false, activePath: null, draftPath: null, speculativeActive: false };
      const data = await res.json();
      const first = data?.data?.[0];
      const meta = first?.relic_meta || {};
      return {
        online: true,
        activePath: meta.path || first?.id || null,
        draftPath: meta.draft_path || null,
        speculativeActive: Boolean(meta.speculative_active),
        meta,
      };
    } catch {
      return { online: false, activePath: null, draftPath: null, speculativeActive: false };
    }
  }

  async reloadModel(modelRelativePath, draftModelId = '') {
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/v1/models/reload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model_path: modelRelativePath,
          draft_model_path: draftModelId || '',
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) return true;
      if (res.status !== 404) {
        const errBody = await res.json().catch(() => ({}));
        const err = new Error(errBody?.error?.message || `El motor rechazó la recarga (HTTP ${res.status}).`);
        err.code = errBody?.error?.code || 'ERR_ENGINE_RELOAD';
        err.httpStatus = res.status;
        throw err;
      }
      return false;
    } catch (err) {
      if (err.httpStatus) throw err;
      console.warn('[RelicEngineClient] Motor offline durante cambio de modelo; persistido en registry.json:', err.message);
      return false;
    }
  }

  async warmup() {
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/v1/models/warmup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({ status: 'ok', warmed: true }));
        return { ok: true, data };
      }
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody?.error?.message || `Fallo al calentar modelo (HTTP ${res.status})`);
      err.httpStatus = res.status;
      throw err;
    } catch (err) {
      if (err.httpStatus) throw err;
      const wrapErr = new Error(`Motor no disponible para warmup: ${err.message}`);
      wrapErr.httpStatus = 503;
      throw wrapErr;
    }
  }
}
