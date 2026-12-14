import { ENDPOINTS, buildApiUrl } from '../config/endpoints';
import { cpFetch } from './controlPlaneClient';
import { getStoredToken } from './controlPlaneAuth';
import type {
  SetupInitializePayload,
  SetupInitializeResponse,
  SetupPreflightReport,
  SetupStatus,
} from '../types/setup';

export async function fetchSetupStatus(): Promise<SetupStatus> {
  return cpFetch<SetupStatus>(ENDPOINTS.SETUP_STATUS, { method: 'GET' });
}

export async function initializeInstance(
  payload: SetupInitializePayload
): Promise<SetupInitializeResponse> {
  return cpFetch<SetupInitializeResponse>(ENDPOINTS.SETUP_INITIALIZE, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchSetupPreflight(): Promise<SetupPreflightReport> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(buildApiUrl(ENDPOINTS.SETUP_PREFLIGHT), {
    method: 'GET',
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Preflight HTTP ${res.status}`);
  }
  return (await res.json()) as SetupPreflightReport;
}
