// Simple Domain — Run Ledger Client (server-to-server con Control Plane)
import { config } from '../../config.mjs';

function getInternalHeaders(internalSecret = null) {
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
  return {
    'Content-Type': 'application/json',
    'X-Internal-Secret': secret,
  };
}

function getCpUrl(controlPlaneUrl = null) {
  return String(
    controlPlaneUrl || process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100'
  ).replace(/\/+$/, '');
}

export async function recordRunLedgerEntry({
  userId,
  actionType,
  target,
  diffPreview = '',
  rollbackAvailable = false,
  rollbackRef = '',
  fetchImpl = globalThis.fetch,
  controlPlaneUrl = null,
  internalSecret = null,
} = {}) {
  const res = await fetchImpl(`${getCpUrl(controlPlaneUrl)}/api/internal/run-ledger/record`, {
    method: 'POST',
    headers: getInternalHeaders(internalSecret),
    body: JSON.stringify({ userId, actionType, target, diffPreview, rollbackAvailable, rollbackRef }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    throw new Error(`RunLedger record HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchRunLedgerEntry(id, {
  fetchImpl = globalThis.fetch,
  controlPlaneUrl = null,
  internalSecret = null,
} = {}) {
  const res = await fetchImpl(`${getCpUrl(controlPlaneUrl)}/api/internal/run-ledger/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: getInternalHeaders(internalSecret),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  return res.json();
}
