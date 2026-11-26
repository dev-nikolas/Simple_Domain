// Simple Domain — Token Usage Tracker (Singleton de Telemetría)
// Registra tokens consumidos (prompt, completion, total) y tasa de transferencia.

class TokenUsageTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.promptTokens = 0;
    this.completionTokens = 0;
    this.totalTokens = 0;
    this.totalRequests = 0;
    this.lastInference = {
      timestamp: Date.now(),
      promptTokens: 0,
      completionTokens: 0,
      durationMs: 0,
      tokensPerSecond: 0,
    };
  }

  recordInference({ promptTokens = 0, completionTokens = 0, durationMs = 0 }) {
    const pTokens = Math.max(0, Number(promptTokens) || 0);
    const cTokens = Math.max(0, Number(completionTokens) || 0);
    const dur = Math.max(1, Number(durationMs) || 1);
    const tps = Math.round(((cTokens / dur) * 1000) * 10) / 10;

    this.promptTokens += pTokens;
    this.completionTokens += cTokens;
    this.totalTokens += (pTokens + cTokens);
    this.totalRequests += 1;

    this.lastInference = {
      timestamp: Date.now(),
      promptTokens: pTokens,
      completionTokens: cTokens,
      durationMs: dur,
      tokensPerSecond: tps,
    };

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
    };
  }
}

export const tokenUsageTracker = new TokenUsageTracker();
