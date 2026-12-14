import { ENDPOINTS } from '../config/endpoints';
import { cpFetch } from './controlPlaneClient';
import type { GatewayApiKeyItem, GatewayKeyCreateResponse } from '../types/connection';

export async function listGatewayKeys(): Promise<GatewayApiKeyItem[]> {
  const res = await cpFetch<{ keys: GatewayApiKeyItem[] }>(ENDPOINTS.USER_GATEWAY_KEYS, {
    method: 'GET',
  });
  return res.keys ?? [];
}

export async function createGatewayKey(
  name: string,
  scope = 'gateway:chat,models'
): Promise<GatewayKeyCreateResponse> {
  return cpFetch<GatewayKeyCreateResponse>(ENDPOINTS.USER_GATEWAY_KEYS, {
    method: 'POST',
    body: JSON.stringify({ name, scope }),
  });
}

export async function revokeGatewayKey(id: string): Promise<{ revoked: boolean; id: string }> {
  return cpFetch<{ revoked: boolean; id: string }>(
    `${ENDPOINTS.USER_GATEWAY_KEYS}/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}
