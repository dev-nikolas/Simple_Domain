import { ENDPOINTS, buildApiUrl } from '../config/endpoints';
import { getStoredToken } from './controlPlaneAuth';
import type { ConnectionProfile, ConnectionProfileUpdate } from '../types/connection';

function authHeaders(): Record<string, string> {
  const token = getStoredToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function getConnectionProfile(): Promise<ConnectionProfile> {
  const res = await fetch(buildApiUrl(ENDPOINTS.CONNECTION_PROFILE), {
    method: 'GET',
    headers: authHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Error ${res.status} al obtener perfil de conexión`);
  return (await res.json()) as ConnectionProfile;
}

export async function updateConnectionProfile(
  payload: ConnectionProfileUpdate
): Promise<ConnectionProfile> {
  const res = await fetch(buildApiUrl(ENDPOINTS.CONNECTION_PROFILE), {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Error ${res.status} al guardar conexión`);
  }
  return (await res.json()) as ConnectionProfile;
}

export async function probeConnection(): Promise<ConnectionProfile> {
  const res = await fetch(buildApiUrl(ENDPOINTS.CONNECTION_PROBE), {
    method: 'POST',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(`Error ${res.status} al probar conexión`);
  return (await res.json()) as ConnectionProfile;
}
