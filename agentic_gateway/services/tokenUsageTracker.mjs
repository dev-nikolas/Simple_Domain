// Simple Domain — Token Usage Tracker (Buffer transitorio en memoria + envío a Control Plane)
// Reenvía la telemetría de uso al Control Plane (PostgreSQL + Redis como única fuente de verdad).

import { config } from '../config.mjs';

class TokenUsageTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.promptTokens = 0;
    this.completionTokens = 0;
    this.totalTokens = 0;
    this.totalRequests = 0;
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

    const uKey = userId ? String(userId).trim() : '';
    if (uKey) {
      const prevUser = this.usageByUser[uKey] || {
        requests: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      };
      this.usageByUser[uKey] = {
        requests: prevUser.requests + 1,
        promptTokens: prevUser.promptTokens + pTokens,
        completionTokens: prevUser.completionTokens + cTokens,
        totalTokens: prevUser.totalTokens + pTokens + cTokens,
      };
    }

    this.lastInference = {
      timestamp: now,
      modelId: mKey,
      promptTokens: pTokens,
      completionTokens: cTokens,
      durationMs: dur,
      tokensPerSecond: tps,
    };

    const serviceToken = process.env.CONTROL_PLANE_SERVICE_TOKEN || config.CONTROL_PLANE_SERVICE_TOKEN;
    const bearer = authHeader || (serviceToken ? `Bearer ${serviceToken}` : null);
    if (bearer && (userId || authHeader)) {
      const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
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
          origin: origin || undefined,
          provider: provider || undefined,
        }),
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
      usageByModel: { ...this.usageByModel },
      usageByUser: { ...this.usageByUser },
    };
  }
}

export { TokenUsageTracker };
export const tokenUsageTracker = new TokenUsageTracker();
