import { ENDPOINTS } from '../config/endpoints';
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
