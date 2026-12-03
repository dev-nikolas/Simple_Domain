/**
 * Simple Domain — Cliente HTTP para configuración Runtime Local/Nube y Fabric del Gateway
 */

import { buildApiUrl } from '../config/endpoints';
import { getStoredToken } from './controlPlaneAuth';

export type RuntimeProfile = 'eco' | 'balanced' | 'max';
export type RuntimeBackend = 'cpu' | 'vulkan_hybrid';
export type KvQuantMode = 'q8_0' | 'q4_fwht' | 'f16';
export type SandboxTier = 'off' | 'syntax' | 'wasm-t1' | 'kernel-t2' | 'microvm-t3';
export type CloudStrategy = 'remote-cluster' | 'docker-compose';
export type ComposeProfile = 'cloud-cluster' | 'microvm-kvm' | 'local-cpu';

export interface RelicRuntimeConfig {
  profile: RuntimeProfile;
  backend: RuntimeBackend;
  threads: number;
  spin_wait_us: number;
  prefix_cache_enabled: boolean;
  kv_quant: KvQuantMode;
  speculative_enabled: boolean;
  speculative_k: number;
  sam_enabled: boolean;
  deterministic_strict: boolean;
  sandbox_tier: SandboxTier;
  sandbox_timeout_ms: number;
  sandbox_max_memory_mb: number;
  sandbox_allow_network: boolean;
  toolbox_dir: string;
  python_pack_path: string;
  fabric_mode: string;
  fabric_transport: string;
  fabric_endpoint: string;
}

export interface GatewayRuntimeStatus {
  mode?: 'local' | 'cloud' | 'hybrid' | string;
  activeTarget?: 'local' | 'cloud' | string;
  activeEngineUrl?: string;
  engineConfig?: Partial<RelicRuntimeConfig>;
  cloud?: {
    active?: boolean;
    strategy?: CloudStrategy;
    endpoint?: string;
    endpoints?: string[];
    composeProfile?: ComposeProfile;
    apiKeyRef?: string;
    fallbackToLocal?: boolean;
  };
}

export interface FabricStatusResponse {
  engine?: {
    mode?: string;
    transport?: string;
  };
  gatewayCluster?: {
    totalCloudNodes: number;
    healthyCloudNodes: number;
  };
}

export interface UpdateRuntimeConfigResponse {
  config?: Partial<RelicRuntimeConfig>;
  requiresReload?: boolean;
  engineApplied?: boolean;
}

export interface ActivateCloudModePayload {
  strategy: CloudStrategy;
  mode: 'hybrid' | 'cloud';
  endpoint: string;
  endpoints: string[];
  apiKeyRef: string;
  composeProfile: ComposeProfile;
  fallbackToLocal: boolean;
}

export interface ActivateCloudModeResponse {
  mode: string;
  activeEngineUrl: string;
}

export interface DeactivateCloudModeResponse {
  activeEngineUrl: string;
  stoppedContainers?: boolean;
}

async function runtimeFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(buildApiUrl(path), {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || data?.error || `HTTP ${res.status}`;
    throw new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
  }
  return data as T;
}

export const runtimeApi = {
  getGatewayRuntime(): Promise<GatewayRuntimeStatus> {
    return runtimeFetch<GatewayRuntimeStatus>('/v1/gateway/runtime');
  },

  getFabricStatus(): Promise<FabricStatusResponse> {
    return runtimeFetch<FabricStatusResponse>('/v1/fabric/status');
  },

  updateRuntimeConfig(config: RelicRuntimeConfig): Promise<UpdateRuntimeConfigResponse> {
    return runtimeFetch<UpdateRuntimeConfigResponse>('/v1/runtime/config', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  },

  activateCloudMode(payload: ActivateCloudModePayload): Promise<ActivateCloudModeResponse> {
    return runtimeFetch<ActivateCloudModeResponse>('/v1/gateway/cloud/activate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deactivateCloudMode(stopContainers: boolean): Promise<DeactivateCloudModeResponse> {
    return runtimeFetch<DeactivateCloudModeResponse>('/v1/gateway/cloud/deactivate', {
      method: 'POST',
      body: JSON.stringify({ stopContainers }),
    });
  },
};
