import { ENDPOINTS, buildApiUrl } from '../config/endpoints';
import { getStoredToken } from './controlPlaneAuth';
import type {
  FormatPolicy,
  RuntimeResourceLimitsState,
  StorageBreakdownResponse,
} from '../types/runtimeBudget';

function authHeaders(): Record<string, string> {
  const token = getStoredToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchSystemStorage(): Promise<StorageBreakdownResponse> {
  const res = await fetch(buildApiUrl(ENDPOINTS.SYSTEM_STORAGE), {
    method: 'GET',
    headers: authHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Storage HTTP ${res.status}`);
  return (await res.json()) as StorageBreakdownResponse;
}

export async function fetchRuntimeResourceState(): Promise<{
  formatPolicy: FormatPolicy;
  runtimeLimits: RuntimeResourceLimitsState | null;
}> {
  const res = await fetch(buildApiUrl(ENDPOINTS.MODELS_RESOURCE_CONFIG), {
    method: 'GET',
    headers: authHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`ResourceConfig HTTP ${res.status}`);
  const data = (await res.json()) as {
    config?: { formatPolicy?: FormatPolicy };
    runtime?: { runtimeLimits?: RuntimeResourceLimitsState | null };
  };
  return {
    formatPolicy: data?.config?.formatPolicy || 'gguf_direct',
    runtimeLimits: data?.runtime?.runtimeLimits || null,
  };
}

export async function updateFormatPolicy(formatPolicy: FormatPolicy): Promise<FormatPolicy> {
  const res = await fetch(buildApiUrl(ENDPOINTS.MODELS_RESOURCE_CONFIG), {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ formatPolicy }),
  });
  if (!res.ok) throw new Error(`Error ${res.status} al guardar política de formato`);
  return formatPolicy;
}
