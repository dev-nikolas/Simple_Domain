export type RunLedgerStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'executed'
  | 'rolled_back';

export interface RunLedgerItem {
  id: string;
  userId: string;
  actionType: string;
  target: string;
  diffPreview: string;
  status: RunLedgerStatus;
  rollbackAvailable: boolean;
  rollbackRef: string;
  approvedBy: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspacePolicy {
  allowedRoots: string[];
  blockedPatterns: string[];
  requireWorktreeForCode: boolean;
  updatedAt: string;
}

export interface EncryptedBackupPackage {
  version: string;
  createdAt: string;
  sha256: string;
  encryptedPayload: string;
}
