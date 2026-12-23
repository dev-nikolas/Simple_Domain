// Simple Domain — Internal External Credential Resolver (via Control Plane)
import { config } from '../../config.mjs';

export async function resolveExternalCredential({
  userId,
  provider,
  credentialId = null,
  fetchImpl = globalThis.fetch,
  controlPlaneUrl = null,
  internalSecret = null,
} = {}) {
  const cpUrl = String(
    controlPlaneUrl || process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100'
  ).replace(/\/+$/, '');
  const secret = String(
    internalSecret
    || process.env.CONTROL_PLANE_INTERNAL_SECRET
    || process.env.CONTROL_PLANE_SECRET
    || config.CONTROL_PLANE_SERVICE_TOKEN
    || ''
  ).trim();
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('CONTROL_PLANE_INTERNAL_SECRET requerido en producción (sin fallback inseguro).');
  }

  try {
    const res = await fetchImpl(`${cpUrl}/api/internal/external-credentials/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': secret,
      },
      body: JSON.stringify({ userId, provider, credentialId }),
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      return {
        allowed: false,
        status: res.status === 401 ? 502 : res.status,
        code: 'EXTERNAL_CREDENTIAL_MISSING',
        error: `Control Plane respondió HTTP ${res.status} al resolver credencial.`,
      };
    }

    const data = await res.json();
    if (!data?.allowed) {
      const code = data?.code || 'EXTERNAL_CREDENTIAL_MISSING';
      const status = code === 'AIRGAPPED_MODE_ACTIVE' || code === 'CLOUD_ACCESS_BLOCKED' ? 403 : 424;
      return {
        allowed: false,
        status,
        code,
        error: data?.error || `No hay credencial activa para ${provider}.`,
      };
    }

    return data;
  } catch (err) {
    return {
      allowed: false,
      status: 503,
      code: 'CONTROL_PLANE_UNREACHABLE',
      error: err?.message || 'Control Plane inaccesible al resolver credencial externa.',
    };
  }
}
