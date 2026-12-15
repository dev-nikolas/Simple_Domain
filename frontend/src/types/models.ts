/**
 * Simple Domain — Tipos de Dominio para Gestión Universal de Modelos RELIC (.relic)
 */

export interface InstalledRelicModel {
  id: string;
  slug: string;
  displayName: string;
  geminiTier: string;
  relativePath: string;
  sizeBytes: number;
  sizeMB: number;
  validSizeMatch: boolean;
  version: number;
  numLayers: number;
  hiddenDim: number;
  intermediateDim: number;
  numHeads: number;
  numKvHeads: number;
  headDim: number;
  vocabSize: number;
  maxSeqLen: number;
  quantDtype: number;
  quantLabel: string;
  fwhtRotated: boolean;
  loraCompatible1536: boolean;
  sourceRepo: string | null;
  origin?: 'local' | 'vps' | 'cloud';
  provider?: string;
  updatedAt: string;
}

export interface StagingModelItem {
  stagingId: string;
  sourceRepo: string;
  displayName: string;
  format: 'safetensors' | 'pytorch_bin' | 'gguf' | 'relic_binary' | 'unknown';
  status: 'ready' | 'partial' | 'git_lfs_incomplete' | 'incomplete';
  statusReason: string;
  totalBytes: number;
  expectedBytes: number;
  partBytes: number;
  sizeMB: number;
  expectedSizeMB: number;
  resumable: boolean;
  archInfo: {
    modelType: string;
    hiddenSize: number;
    numLayers: number;
    vocabSize: number;
  } | null;
}

export interface RecommendedModelItem {
  id: string;
  slug: string;
  repoId: string;
  displayName: string;
  geminiTier: string;
  badge: string;
  recommendedQuant: 'q4_0_4x4' | 'int8_row';
  recommendedFwht: boolean;
  estimatedRamGB?: number;
  fitStatus?: 'optimal' | 'tight' | 'incompatible_ram' | 'no_avx2';
  fitLabel?: string;
  fitReason?: string;
  estimatedRawSizeMB: number;
  estimatedRelicSizeMB: number;
  benchmarkSummary: string;
  latencyNote: string;
  description: string;
  installState: 'installed' | 'staging_ready' | 'staging_partial' | 'staging_incomplete' | 'staging_git_lfs_incomplete' | 'not_downloaded';
  stagingId: string | null;
}

export interface ModelJobError {
  code: string;
  title: string;
  message: string;
  hint?: string;
}

export interface ModelJobSnapshot {
  id: string;
  type: 'download' | 'convert';
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  pct: number;
  stage: string;
  detail: string;
  bytesDownloaded: number;
  totalBytes: number;
  speedMBps: number;
  logs: string[];
  error: ModelJobError | null;
  result: Record<string, unknown> | null;
  meta: {
    source?: string;
    stagingId?: string;
    quant?: string;
    fwht?: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ModelsOverviewResponse {
  activeModelId: string | null;
  activeDraftModelId: string | null;
  engineOnline: boolean;
  speculativeActive: boolean;
  engineWarmedUp?: boolean;
  freeDiskBytes: number | null;
  freeDiskGB: number | null;
  modelsRootRelative: string;
  installed: InstalledRelicModel[];
  staging: StagingModelItem[];
  recommended: RecommendedModelItem[];
  activeJobs: ModelJobSnapshot[];
}

export interface ModelSettings {
  slug: string;
  systemPrompt: string;
  enableRelicAgent: boolean;
  temperature: number;
  maxTokens: number;
  autoWarmup: boolean;
  useCustomSettings?: boolean;
  cartridges?: string[];
  allowedPaths?: string[];
  updatedAt?: string;
}

export interface ModelTokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  avgTokPerSec: number;
  requests: number;
  lastUsed: number;
}

export interface TokenConsumptionTelemetry {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  totalRequests: number;
  averageTokensPerSec: number;
  usageByModel?: Record<string, ModelTokenUsage>;
  lastInference: {
    timestamp: number;
    modelId?: string | null;
    promptTokens: number;
    completionTokens: number;
    durationMs: number;
    tokensPerSecond: number;
  };
}
