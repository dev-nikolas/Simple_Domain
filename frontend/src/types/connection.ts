export type ConnectionMode = 'local_network' | 'vps_ssh';
export type ConnectionStatus = 'connected' | 'degraded' | 'disconnected';

export interface ConnectionProfile {
  mode: ConnectionMode;
  localUrl: string;
  vpsHost: string;
  sshUser: string;
  sshPort: number;
  sshKeyPath: string;
  sshKeyFingerprint: string;
  status: ConnectionStatus;
  reconnectAttempts: number;
  nextRetryMs: number;
  lastCheckedAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  recoverySteps: string[];
}

export interface ConnectionProfileUpdate {
  mode: ConnectionMode;
  localUrl?: string;
  vpsHost?: string;
  sshUser?: string;
  sshPort?: number;
  sshKeyPath?: string;
  sshKeyFingerprint?: string;
}

export interface GatewayApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface GatewayKeyCreateResponse {
  id: string;
  name: string;
  keyPrefix: string;
  scope: string;
  createdAt: string;
  plainKey: string;
}
