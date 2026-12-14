export type HardwareTier5 = 'baja' | 'media-baja' | 'media' | 'media-alta' | 'alta';
export type FormatPolicy = 'gguf_direct' | 'relic_optimized';

export interface RuntimeResourceLimitsState {
  active_format: 'gguf' | 'relic';
  desired: {
    max_inference_threads: number;
    max_context_tokens: number;
    max_prefill_chunk_tokens: number;
    allow_swap_spill: boolean;
    power_profile: string;
  };
  effective: {
    threads_effective: number;
    context_effective: number;
    prefill_chunk_effective: number;
    allow_swap_spill: boolean;
    power_profile: string;
    process_rss_mb: number;
    model_mapped_bytes: number;
    kv_bytes_reserved: number;
  };
  partial_limits: boolean;
  limit_reasons: string[];
}

export interface StorageBreakdownResponse {
  totalDiskBytes: number;
  freeDiskBytes: number;
  breakdown: {
    modelsGgufBytes: number;
    modelsRelicBytes: number;
    stagingBytes: number;
    cartridgesBytes: number;
    tempBytes: number;
  };
  models: Array<{ id: string; format: 'gguf' | 'relic'; sizeBytes: number }>;
}
