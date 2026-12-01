// Simple Domain — Token Usage Tracker (Singleton de Telemetría por Modelo)
// Registra tokens consumidos globalmente y por modelId, persistido en data/telemetry.json.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_TELEMETRY_PATH = path.resolve(__dirname, '..', 'data', 'telemetry.json');

class TokenUsageTracker {
  constructor(storagePath = DEFAULT_TELEMETRY_PATH) {
    this.storagePath = storagePath;
    this.reset(false);
    this.loadFromDisk();
  }

  reset(persist = true) {
    this.promptTokens = 0;
    this.completionTokens = 0;
    this.totalTokens = 0;
    this.totalRequests = 0;
    this.usageByModel = {};
    this.lastInference = {
      timestamp: Date.now(),
      modelId: null,
      promptTokens: 0,
      completionTokens: 0,
      durationMs: 0,
      tokensPerSecond: 0,
    };
    if (persist) this.saveToDisk();
  }

  loadFromDisk() {
    try {
      if (!fs.existsSync(this.storagePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.storagePath, 'utf8'));
      if (!raw || typeof raw !== 'object') return;
      this.promptTokens = Number(raw.promptTokens) || 0;
      this.completionTokens = Number(raw.completionTokens) || 0;
      this.totalTokens = Number(raw.totalTokens) || 0;
      this.totalRequests = Number(raw.totalRequests) || 0;
      this.usageByModel = raw.usageByModel && typeof raw.usageByModel === 'object' ? raw.usageByModel : {};
      if (raw.lastInference && typeof raw.lastInference === 'object') {
        this.lastInference = { ...this.lastInference, ...raw.lastInference };
      }
    } catch {
      // Ignorar archivo corrupto o inexistente
    }
  }

  saveToDisk() {
    try {
      fs.mkdirSync(path.dirname(this.storagePath), { recursive: true });
      const tmp = `${this.storagePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.getSnapshot(), null, 2), 'utf8');
      fs.renameSync(tmp, this.storagePath);
    } catch {
      // No bloquear inferencia si falla escritura de telemetría
    }
  }

  recordInference({
    modelId = 'default',
    promptTokens = 0,
    completionTokens = 0,
    durationMs = 0,
    userId = null,
    authHeader = null,
  }) {
    const mKey = String(modelId || 'default').trim() || 'default';
    const pTokens = Math.max(0, Number(promptTokens) || 0);
    const cTokens = Math.max(0, Number(completionTokens) || 0);
    const dur = Math.max(1, Number(durationMs) || 1);
    const tps = Math.round(((cTokens / dur) * 1000) * 10) / 10;
    const now = Date.now();

    this.promptTokens += pTokens;
    this.completionTokens += cTokens;
    this.totalTokens += (pTokens + cTokens);
    this.totalRequests += 1;

    const prev = this.usageByModel[mKey] || {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      avgTokPerSec: 0,
      requests: 0,
      lastUsed: now,
    };
    const nextRequests = prev.requests + 1;
    const nextAvgTps = Math.round((((prev.avgTokPerSec * prev.requests) + tps) / nextRequests) * 10) / 10;

    this.usageByModel[mKey] = {
      promptTokens: prev.promptTokens + pTokens,
      completionTokens: prev.completionTokens + cTokens,
      totalTokens: prev.totalTokens + pTokens + cTokens,
      avgTokPerSec: nextAvgTps,
      requests: nextRequests,
      lastUsed: now,
    };

    this.lastInference = {
      timestamp: now,
      modelId: mKey,
      promptTokens: pTokens,
      completionTokens: cTokens,
      durationMs: dur,
      tokensPerSecond: tps,
    };

    this.saveToDisk();

    const bearer = authHeader || (process.env.CONTROL_PLANE_SERVICE_TOKEN ? `Bearer ${process.env.CONTROL_PLANE_SERVICE_TOKEN}` : null);
    if (bearer && (userId || authHeader)) {
      const cpUrl = String(process.env.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
      fetch(`${cpUrl}/api/usage/record`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer,
        },
        body: JSON.stringify({
          userId: userId || undefined,
          modelId: mKey,
          promptTokens: pTokens,
          completionTokens: cTokens,
          latencyMs: dur,
          tokPerSec: tps,
        }),
      }).catch(() => {});
    }

    return this.getSnapshot();
  }

  getSnapshot() {
    const avgTps = this.lastInference.tokensPerSecond || 0;
    return {
      promptTokens: this.promptTokens,
      completionTokens: this.completionTokens,
      totalTokens: this.totalTokens,
      totalRequests: this.totalRequests,
      lastInference: { ...this.lastInference },
      averageTokensPerSec: avgTps,
      usageByModel: { ...this.usageByModel },
    };
  }
}

export const tokenUsageTracker = new TokenUsageTracker();
