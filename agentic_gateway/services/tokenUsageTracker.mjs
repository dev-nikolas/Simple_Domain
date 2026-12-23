// Simple Domain — Token Usage Tracker (Buffer transitorio en memoria + envío a Control Plane)
// Reenvía la telemetría de uso al Control Plane (PostgreSQL + Redis como única fuente de verdad).

import { config } from '../config.mjs';

const MAX_MODEL_ENTRIES = 500;
const MAX_USER_ENTRIES = 5_000;

function lruSet(map, key, value, maxEntries) {
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

class TokenUsageTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.promptTokens = 0;
    this.completionTokens = 0;
    this.totalTokens = 0;
    this.totalRequests = 0;
    this._usageByModel = new Map();
    this._usageByUser = new Map();
    this.usageByModel = {};
    this.usageByUser = {};
    this.lastInference = {
      timestamp: Date.now(),
      modelId: null,
      promptTokens: 0,
      completionTokens: 0,
      durationMs: 0,
      tokensPerSecond: 0,
    };
  }

  recordInference({
    modelId = 'default',
    promptTokens = 0,
    completionTokens = 0,
    durationMs = 0,
    userId = null,
    authHeader = null,
    origin = null,
    provider = null,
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

    const prev = this._usageByModel.get(mKey) || {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      avgTokPerSec: 0,
      requests: 0,
      lastUsed: now,
    };
    const nextRequests = prev.requests + 1;
    const nextAvgTps = Math.round((((prev.avgTokPerSec * prev.requests) + tps) / nextRequests) * 10) / 10;

    lruSet(this._usageByModel, mKey, {
      promptTokens: prev.promptTokens + pTokens,
      completionTokens: prev.completionTokens + cTokens,
      totalTokens: prev.totalTokens + pTokens + cTokens,
      avgTokPerSec: nextAvgTps,
      requests: nextRequests,
      lastUsed: now,
    }, MAX_MODEL_ENTRIES);

    const uKey = userId ? String(userId).trim() : '';
    if (uKey) {
      const prevUser = this._usageByUser.get(uKey) || {
        requests: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      };
      lruSet(this._usageByUser, uKey, {
        requests: prevUser.requests + 1,
        promptTokens: prevUser.promptTokens + pTokens,
        completionTokens: prevUser.completionTokens + cTokens,
        totalTokens: prevUser.totalTokens + pTokens + cTokens,
      }, MAX_USER_ENTRIES);
    }

    this.usageByModel = Object.fromEntries(this._usageByModel);
    this.usageByUser = Object.fromEntries(this._usageByUser);

    this.lastInference = {
      timestamp: now,
      modelId: mKey,
      promptTokens: pTokens,
      completionTokens: cTokens,
      durationMs: dur,
      tokensPerSecond: tps,
    };

    const internalSecret = String(
      process.env.CONTROL_PLANE_INTERNAL_SECRET
      || process.env.CONTROL_PLANE_SECRET
      || process.env.CONTROL_PLANE_SERVICE_TOKEN
      || config.CONTROL_PLANE_SERVICE_TOKEN
      || ''
    ).trim();
    const bearer = authHeader || (internalSecret ? `Bearer ${internalSecret}` : null);
    if (bearer && (userId || authHeader)) {
      const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
      const headers = {
        'Content-Type': 'application/json',
        Authorization: bearer,
      };
      if (internalSecret) {
        headers['X-Internal-Secret'] = internalSecret;
      }
      fetch(`${cpUrl}/api/usage/record`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userId: userId || undefined,
          modelId: mKey,
          promptTokens: pTokens,
          completionTokens: cTokens,
          latencyMs: dur,
          tokPerSec: tps,
          origin: origin || undefined,
          provider: provider || undefined,
        }),
        signal: AbortSignal.timeout(5000),
      })
        .then((resp) => {
          if (!resp.ok) {
            console.warn(`[TokenUsageTracker] Control Plane /api/usage/record respondió HTTP ${resp.status}`);
          }
        })
        .catch((err) => {
          console.warn(`[TokenUsageTracker] Error enviando telemetría a Control Plane: ${err?.message || err}`);
        });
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
      usageByModel: Object.fromEntries(this._usageByModel),
      usageByUser: Object.fromEntries(this._usageByUser),
    };
  }
}

export { TokenUsageTracker };
export const tokenUsageTracker = new TokenUsageTracker();
