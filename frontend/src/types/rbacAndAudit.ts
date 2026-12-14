export type RbacRole = 'admin' | 'operator' | 'user';

export interface ToolPermissions {
  read: boolean;
  write: boolean;
  shell: boolean;
  network: boolean;
}

export interface UserRbacPolicy {
  userId: string;
  role: RbacRole;
  allowedModels: string[];
  toolPermissions: ToolPermissions;
  updatedAt: string;
}

export interface UserInvitationItem {
  id: string;
  email: string;
  role: RbacRole;
  cloudAccess: boolean;
  tokenLimit: number | null;
  invitedBy: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreateInvitationResponse {
  id: string;
  email: string;
  role: RbacRole;
  expiresAt: string;
  inviteToken: string;
}

export interface AuditLogItem {
  id: string;
  timestamp: string;
  action: string;
  actorId: string;
  targetId: string | null;
  ipAddress: string | null;
  success: boolean;
  detail: string | null;
}

export interface AuditLogsPage {
  items: AuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
}
