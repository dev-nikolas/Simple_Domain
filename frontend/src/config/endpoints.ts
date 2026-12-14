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
  USER_EXTERNAL_CREDENTIALS: '/api/user/external-credentials',
  ADMIN_CLOUD_PROVIDERS: '/api/admin/cloud-providers',
  ADMIN_INVITATIONS: '/api/admin/invitations',
  AUTH_ACCEPT_INVITE: '/api/auth/accept-invite',
  ADMIN_AUDIT_LOGS: '/api/admin/audit-logs',
  ADMIN_AUDIT_LOGS_EXPORT: '/api/admin/audit-logs/export',
  RUN_LEDGER: '/api/run-ledger',
  ADMIN_WORKSPACE_POLICIES: '/api/admin/workspace-policies',
  ADMIN_BACKUP_EXPORT: '/api/admin/backup/export',
  ADMIN_BACKUP_RESTORE: '/api/admin/backup/restore',
  SETUP_PREFLIGHT: '/v1/setup/preflight',
  SYSTEM_STORAGE: '/v1/system/storage',
  MODELS_RESOURCE_CONFIG: '/v1/models/resource-config',
  CONNECTION_PROFILE: '/v1/connection/profile',
  CONNECTION_PROBE: '/v1/connection/probe',
} as const;

export type EndpointKey = keyof typeof ENDPOINTS;

export function buildApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}
