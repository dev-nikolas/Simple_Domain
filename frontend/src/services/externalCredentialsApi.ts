import { buildApiUrl, ENDPOINTS } from '../config/endpoints';
import { cpFetch } from './controlPlaneClient';
import type {
  CloudProviderConfigItem,
  ExternalCredentialItem,
  ExternalProviderId,
  UpsertCloudProviderPayload,
  UpsertExternalCredentialPayload,
} from '../types/externalProviders';

export async function listExternalCredentials(): Promise<ExternalCredentialItem[]> {
  const res = await cpFetch<{ credentials: ExternalCredentialItem[] }>(
    ENDPOINTS.USER_EXTERNAL_CREDENTIALS,
    { method: 'GET' }
  );
  return res.credentials ?? [];
}

export async function createExternalCredential(
  payload: UpsertExternalCredentialPayload
): Promise<ExternalCredentialItem> {
  return cpFetch<ExternalCredentialItem>(ENDPOINTS.USER_EXTERNAL_CREDENTIALS, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateExternalCredential(
  id: string,
  payload: UpsertExternalCredentialPayload
): Promise<ExternalCredentialItem> {
  return cpFetch<ExternalCredentialItem>(
    `${ENDPOINTS.USER_EXTERNAL_CREDENTIALS}/${encodeURIComponent(id)}`,
    { method: 'PUT', body: JSON.stringify(payload) }
  );
}

export async function deleteExternalCredential(id: string): Promise<void> {
  await cpFetch<{ deleted: boolean }>(
    `${ENDPOINTS.USER_EXTERNAL_CREDENTIALS}/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

export async function listCloudProviders(): Promise<CloudProviderConfigItem[]> {
  const res = await cpFetch<{ providers: CloudProviderConfigItem[] }>(
    ENDPOINTS.ADMIN_CLOUD_PROVIDERS,
    { method: 'GET' }
  );
  return res.providers ?? [];
}

export async function upsertCloudProvider(
  provider: ExternalProviderId,
  payload: UpsertCloudProviderPayload
): Promise<CloudProviderConfigItem> {
  return cpFetch<CloudProviderConfigItem>(
    `${ENDPOINTS.ADMIN_CLOUD_PROVIDERS}/${encodeURIComponent(provider)}`,
    { method: 'PUT', body: JSON.stringify(payload) }
  );
}

export async function deleteCloudProvider(provider: ExternalProviderId): Promise<void> {
  await cpFetch<{ deleted: boolean }>(
    `${ENDPOINTS.ADMIN_CLOUD_PROVIDERS}/${encodeURIComponent(provider)}`,
    { method: 'DELETE' }
  );
}

export async function listLocalExternalCredentials(): Promise<ExternalCredentialItem[]> {
  const res = await fetch(buildApiUrl('/v1/local/external-credentials'), { cache: 'no-store' });
  if (!res.ok) throw new Error(`Error HTTP ${res.status}`);
  const data = (await res.json()) as { credentials?: ExternalCredentialItem[] };
  return data.credentials ?? [];
}

export async function createLocalExternalCredential(
  payload: UpsertExternalCredentialPayload
): Promise<ExternalCredentialItem> {
  const res = await fetch(buildApiUrl('/v1/local/external-credentials'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as ExternalCredentialItem & { error?: string };
  if (!res.ok) throw new Error(data.error || `Error HTTP ${res.status}`);
  return data;
}

export async function deleteLocalExternalCredential(id: string): Promise<void> {
  const res = await fetch(buildApiUrl(`/v1/local/external-credentials/${encodeURIComponent(id)}`), {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Error HTTP ${res.status}`);
}
