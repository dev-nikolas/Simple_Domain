// Simple Domain — Auto-Ajuste Operativo al Arranque y Normalización desired/effective
import { detectHardwareProfile } from './hardwareProfiler.mjs';
import { getResourceConfig, saveResourceConfig } from './resourceConfigService.mjs';

export function computeAutoTunedLimits(hw) {
  const ramGB = Number(hw?.totalRamGB || 8);
  const threads = Math.max(1, Math.min(8, Number(hw?.recommendedThreads || 2)));

  if (ramGB <= 4.5) {
    return {
      max_inference_threads: Math.min(2, threads),
      max_context_tokens: 1024,
      max_prefill_chunk_tokens: 16,
      allow_swap_spill: false,
      power_profile: 'power_saver',
      ram_budget_pct: 55,
      formatPolicy: 'gguf_direct',
    };
  }

  if (ramGB <= 9) {
    return {
      max_inference_threads: Math.min(4, threads),
      max_context_tokens: 2048,
      max_prefill_chunk_tokens: 32,
      allow_swap_spill: false,
      power_profile: 'balanced',
      ram_budget_pct: 60,
      formatPolicy: 'gguf_direct',
    };
  }

  return {
    max_inference_threads: threads,
    max_context_tokens: 4096,
    max_prefill_chunk_tokens: 64,
    allow_swap_spill: false,
    power_profile: 'balanced',
    ram_budget_pct: 65,
    formatPolicy: 'relic_optimized',
  };
}

export function autoTuneResourceConfigOnBoot({
  hardwareProfile = null,
  getConfigFn = getResourceConfig,
  saveConfigFn = saveResourceConfig,
} = {}) {
  const current = getConfigFn();
  if (current.autoTuned === false) {
    return { applied: false, reason: 'manual_override', config: current };
  }
  const hw = hardwareProfile || detectHardwareProfile();
  const tuned = computeAutoTunedLimits(hw);
  const saved = saveConfigFn({ ...tuned, autoTuned: true });
  return {
    applied: Boolean(saved?.ok),
    reason: hw.hardwareTier5 || hw.recommendedTier || 'auto',
    config: saved?.config || current,
  };
}

export function extractRuntimeLimitsSnapshot(healthRaw, resourceConfig = null) {
  const cfg = resourceConfig || getResourceConfig();
  const res = healthRaw?.resources || {};
  const rawReasons = typeof res.limit_reasons === 'string'
    ? res.limit_reasons.split(',').map((s) => s.trim()).filter(Boolean)
    : Array.isArray(res.limit_reasons)
      ? res.limit_reasons
      : [];

  return {
    active_format: healthRaw?.active_format || (String(healthRaw?.active_model || '').toLowerCase().endsWith('.gguf') ? 'gguf' : 'relic'),
    desired: {
      max_inference_threads: Number(res.desired_threads ?? cfg.max_inference_threads ?? 2),
      max_context_tokens: Number(cfg.max_context_tokens ?? 2048),
      max_prefill_chunk_tokens: Number(cfg.max_prefill_chunk_tokens ?? 32),
      allow_swap_spill: Boolean(cfg.allow_swap_spill),
      power_profile: cfg.power_profile || 'balanced',
    },
    effective: {
      threads_effective: Number(res.effective_threads ?? cfg.max_inference_threads ?? 2),
      context_effective: Number(res.effective_context_tokens || res.max_context_tokens || cfg.max_context_tokens || 2048),
      prefill_chunk_effective: Number(res.max_prefill_chunk_tokens ?? cfg.max_prefill_chunk_tokens ?? 32),
      allow_swap_spill: Boolean(res.allow_swap_spill ?? cfg.allow_swap_spill),
      power_profile: res.power_profile || cfg.power_profile || 'balanced',
      process_rss_mb: Number(res.process_rss_mb ?? 0),
      model_mapped_bytes: Number(res.model_mapped_bytes ?? 0),
      kv_bytes_reserved: Number(res.kv_bytes_reserved ?? 0),
    },
    partial_limits: Boolean(res.partial_limits) || rawReasons.length > 0,
    limit_reasons: rawReasons,
  };
}
