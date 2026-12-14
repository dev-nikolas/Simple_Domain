import { ENDPOINTS } from '../config/endpoints';
import { getControlPlaneUrl, getStoredToken } from './controlPlaneAuth';
import { cpFetch } from './controlPlaneClient';
import type { ControlPlaneUser } from './controlPlaneTypes';
import type {
  AuditLogsPage,
  CreateInvitationResponse,
  RbacRole,
  ToolPermissions,
  UserInvitationItem,
  UserRbacPolicy,
} from '../types/rbacAndAudit';

export async function listInvitations(): Promise<UserInvitationItem[]> {
  const res = await cpFetch<{ invitations: UserInvitationItem[] }>(ENDPOINTS.ADMIN_INVITATIONS, { method: 'GET' });
  return res.invitations ?? [];
}

export async function createInvitation(payload: {
  email: string;
  role: RbacRole;
  expiresInHours?: number;
  cloudAccess?: boolean;
  tokenLimit?: number | null;
}): Promise<CreateInvitationResponse> {
  return cpFetch<CreateInvitationResponse>(ENDPOINTS.ADMIN_INVITATIONS, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function revokeInvitation(id: string): Promise<void> {
  await cpFetch(`${ENDPOINTS.ADMIN_INVITATIONS}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function acceptInvitation(payload: {
  token: string;
  name: string;
  password: string;
}): Promise<{ token: string; user: ControlPlaneUser }> {
  return cpFetch<{ token: string; user: ControlPlaneUser }>(ENDPOINTS.AUTH_ACCEPT_INVITE, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getUserRbacPermissions(userId: string): Promise<UserRbacPolicy> {
  return cpFetch<UserRbacPolicy>(`/api/admin/users/${encodeURIComponent(userId)}/permissions`, { method: 'GET' });
}

export async function updateUserRbacPermissions(
  userId: string,
  payload: { role?: RbacRole; allowedModels?: string[]; toolPermissions?: ToolPermissions }
): Promise<UserRbacPolicy> {
  return cpFetch<UserRbacPolicy>(`/api/admin/users/${encodeURIComponent(userId)}/permissions`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function queryAuditLogs(params: {
  userId?: string;
  action?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}): Promise<AuditLogsPage> {
  const qs = new URLSearchParams();
  if (params.userId) qs.set('userId', params.userId);
  if (params.action) qs.set('action', params.action);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  qs.set('page', String(params.page ?? 1));
  qs.set('pageSize', String(params.pageSize ?? 50));
  return cpFetch<AuditLogsPage>(`${ENDPOINTS.ADMIN_AUDIT_LOGS}?${qs.toString()}`, { method: 'GET' });
}

export async function exportAuditLogs(
  format: 'json' | 'csv',
  params: { userId?: string; action?: string; from?: string; to?: string }
): Promise<void> {
  const qs = new URLSearchParams({ format });
  if (params.userId) qs.set('userId', params.userId);
  if (params.action) qs.set('action', params.action);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);

  const token = getStoredToken();
  const base = getControlPlaneUrl().replace(/\/+$/, '');
  const res = await fetch(`${base}${ENDPOINTS.ADMIN_AUDIT_LOGS_EXPORT}?${qs.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Export HTTP ${res.status}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `audit-logs.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}
