// Simple Domain — Enriquecedor de Catálogo de Modelos según Topología
import { classifyModelOrigin } from './modelOriginClassifier.mjs';
import { detectRequestTopology } from '../connection/requestTopologyDetector.mjs';

export function buildTopologyCacheSuffix(req) {
  const conn = detectRequestTopology(req);
  return `${conn.topology}:${conn.host}`;
}

export function enrichModelsOverviewWithTopology(data, req = null) {
  const connection = detectRequestTopology(req);
  const ctx = {
    hostModelOrigin: connection.hostModelOrigin,
    isRemoteWebClient: connection.isRemoteWebClient,
  };

  const installed = Array.isArray(data?.installed)
    ? data.installed.map((m) => classifyModelOrigin(m, ctx))
    : [];

  const recommended = Array.isArray(data?.recommended)
    ? data.recommended.map((m) => classifyModelOrigin(m, ctx))
    : [];

  return {
    ...data,
    installed,
    recommended,
    connection,
  };
}
