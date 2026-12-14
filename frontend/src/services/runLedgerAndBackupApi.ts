import { ENDPOINTS } from '../config/endpoints';
import { cpFetch } from './controlPlaneClient';
import type {
  EncryptedBackupPackage,
  RunLedgerItem,
  WorkspacePolicy,
} from '../types/runLedgerAndBackup';

export async function listRunLedger(): Promise<RunLedgerItem[]> {
  const res = await cpFetch<{ items: RunLedgerItem[] }>(ENDPOINTS.RUN_LEDGER, { method: 'GET' });
  return res.items ?? [];
}

export async function approveRunLedgerItem(id: string): Promise<RunLedgerItem> {
  return cpFetch<RunLedgerItem>(`${ENDPOINTS.RUN_LEDGER}/${encodeURIComponent(id)}/approve`, { method: 'POST' });
}

export async function rejectRunLedgerItem(id: string, reason = ''): Promise<RunLedgerItem> {
  return cpFetch<RunLedgerItem>(`${ENDPOINTS.RUN_LEDGER}/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function rollbackRunLedgerItem(id: string): Promise<RunLedgerItem> {
  return cpFetch<RunLedgerItem>(`${ENDPOINTS.RUN_LEDGER}/${encodeURIComponent(id)}/rollback`, { method: 'POST' });
}

export async function getWorkspacePolicy(): Promise<WorkspacePolicy> {
  return cpFetch<WorkspacePolicy>(ENDPOINTS.ADMIN_WORKSPACE_POLICIES, { method: 'GET' });
}

export async function updateWorkspacePolicy(payload: {
  allowedRoots: string[];
  blockedPatterns: string[];
  requireWorktreeForCode: boolean;
}): Promise<WorkspacePolicy> {
  return cpFetch<WorkspacePolicy>(ENDPOINTS.ADMIN_WORKSPACE_POLICIES, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function exportEncryptedBackup(): Promise<EncryptedBackupPackage> {
  return cpFetch<EncryptedBackupPackage>(ENDPOINTS.ADMIN_BACKUP_EXPORT, { method: 'POST' });
}

export async function restoreEncryptedBackup(pkg: EncryptedBackupPackage): Promise<{ restored: boolean }> {
  return cpFetch<{ restored: boolean }>(ENDPOINTS.ADMIN_BACKUP_RESTORE, {
    method: 'POST',
    body: JSON.stringify(pkg),
  });
}
