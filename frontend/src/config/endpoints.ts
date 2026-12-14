/**
 * Simple Domain — Catálogo de Endpoints de la API
 * Rutas relativas del backend local y constructor de URLs.
 */

import { API_BASE_URL } from './env';

export const ENDPOINTS = {
  HEALTH: '/health',
  INFO: '/v1/info',
  SCORE: '/v1/score',
  SETUP_STATUS: '/api/setup/status',
  SETUP_INITIALIZE: '/api/setup/initialize',
  USER_GATEWAY_KEYS: '/api/user/gateway-keys',
  SETUP_PREFLIGHT: '/v1/setup/preflight',
  CONNECTION_PROFILE: '/v1/connection/profile',
  CONNECTION_PROBE: '/v1/connection/probe',
} as const;

export type EndpointKey = keyof typeof ENDPOINTS;

export function buildApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}
