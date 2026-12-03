export type UserRole = 'admin' | 'analyst' | 'user';
export type PlanId = 'none' | 'pro' | 'enterprise';

export interface DesktopReleaseInfo {
  tag: string;
  windowsUrl: string;
  linuxUrl: string;
}

export interface ControlPlaneUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  activeAccount: boolean;
  mustChangePassword?: boolean;
  plan?: PlanId;
  language?: 'es' | 'en' | string;
  avatarUrl?: string | null;
  emailVerified?: boolean;
  createdAt?: string;
  lastSeenAt?: string;
}

export interface ActiveSessionDevice {
  id: string;
  device?: string;
  ip?: string;
  lastActiveAt?: string;
  current?: boolean;
}

export interface UserProfileData {
  user: ControlPlaneUser;
  sessions?: ActiveSessionDevice[];
}

export interface UserProfileUpdate {
  name?: string;
  language?: 'es' | 'en' | string;
  avatarUrl?: string | null;
}

export interface PlanInfo {
  id: PlanId;
  name: string;
  price: string;
  period?: string;
  description?: string;
  features: string[];
  highlighted?: boolean;
  badge?: string;
}

export interface AuthResponse {
  token: string;
  user: ControlPlaneUser;
  verificationToken?: string;
  emailVerificationRequired?: boolean;
}

export interface EmailVerificationResponse {
  ok?: boolean;
  verified?: boolean;
  emailVerified?: boolean;
  user?: ControlPlaneUser;
  message?: string;
}

export interface AdjustUserQuotaPayload {
  deltaTokens?: number;
  customQuotaLimit?: number | null;
  resetUsed?: boolean;
  reason?: string;
  idempotencyKey?: string;
}

export interface ModelsPolicy {
  enabledModels: string[];
  globalRecommended: string[];
  recommendedByUser: Record<string, string[]>;
}

export type ModelPolicyToggleScope = 'enabled' | 'recommended' | 'userRecommended';

export interface ToggleModelPolicyPayload {
  modelId: string;
  scope: ModelPolicyToggleScope;
  enabled: boolean;
  userId?: string;
}

export interface AvailableModelsResponse {
  enabledModels: string[];
  recommended: string[];
}

export interface HfSearchItem {
  id: string;
  downloads?: number;
  likes?: number;
  recommendedQuant?: string;
  reason?: string;
}

export interface UserUsageSummary {
  userId: string;
  email?: string;
  name?: string;
  role?: UserRole;
  activeAccount: boolean;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  totalRequests: number;
  avgTokPerSec: number;
  avgLatencyMs: number;
}

export interface AnalyticsSummary {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  totalRequests?: number;
  avgTokPerSec?: number;
  avgLatencyMs?: number;
  activeUsersCount?: number;
  perUser?: UserUsageSummary[];
  myUsage?: UserUsageSummary;
}

export type ServiceHealthStatus = 'ok' | 'degraded' | 'down' | 'unresponsive';

export interface ServerMetricsSnapshot {
  cpuPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  diskUsedGb: number;
  diskTotalGb: number;
  latencyMs: number;
  recordedAt: string;
  vramMb?: number;
  queueDepth?: number;
  slotsBusy?: number;
  slotsTotal?: number;
  tokPerSec?: number;
}

export interface ServerNode {
  id: string;
  name: string;
  host: string;
  port?: number;
  role: string;
  status: 'online' | 'offline' | 'degraded' | string;
  lastSeenAt?: string;
  nodeToken?: string;
  metrics?: ServerMetricsSnapshot | null;
  cpuPercent?: number;
  memoryUsedMb?: number;
  memoryTotalMb?: number;
  diskUsedGb?: number;
  diskTotalGb?: number;
  latencyMs?: number;
  vramMb?: number;
  queueDepth?: number;
  slotsBusy?: number;
  slotsTotal?: number;
  tokPerSec?: number;
}

export interface ServiceHealthInfo {
  name?: string;
  status?: ServiceHealthStatus | (string & {});
  latencyMs?: number | null;
  details?: string;
  lastCheckedAt?: string;
  vramMb?: number;
  queueDepth?: number;
  slotsBusy?: number;
  slotsTotal?: number;
  tokPerSec?: number;
}

export interface InterServiceLatencyEntry {
  from: string;
  to: string;
  label?: string;
  latencyMs: number | null;
  status?: 'ok' | 'warn' | 'critical' | 'offline' | string;
}

export interface InterServiceLatencies {
  gatewayToControlPlaneMs?: number | null;
  gatewayToEngineMs?: number | null;
  gatewayToRedisMs?: number | null;
  gatewayToMcpMs?: number | null;
  controlPlaneToPostgresMs?: number | null;
  controlPlaneToRedisMs?: number | null;
  links?: InterServiceLatencyEntry[];
}

export interface ServiceConsumptionBreakdown {
  postgres?: {
    dbSizeMb?: number | null;
    activeConnections?: number | null;
    maxConnections?: number | null;
    reason?: string;
  };
  redis?: {
    usedMemoryMb?: number | null;
    maxMemoryMb?: number | null;
    keysCount?: number | null;
    hitRatePercent?: number | null;
    reason?: string;
  };
  gateway?: {
    activeSseStreams?: number | null;
    mcpToolsCount?: number | null;
    rssMemoryMb?: number | null;
    cpuPercent?: number | null;
    vramMb?: number | null;
    queueDepth?: number | null;
    slotsBusy?: number | null;
    slotsTotal?: number | null;
    tokPerSec?: number | null;
    reason?: string;
  };
  engine?: {
    activeModel?: string | null;
    kvCacheMb?: number | null;
    rssMemoryMb?: number | null;
    tokensPerSec?: number | null;
    vramMb?: number | null;
    queueDepth?: number | null;
    slotsBusy?: number | null;
    slotsTotal?: number | null;
    tokPerSec?: number | null;
    reason?: string;
  };
  controlPlane?: {
    cpuPercent?: number | null;
    rssMemoryMb?: number | null;
    activeRequests?: number | null;
    vramMb?: number | null;
    queueDepth?: number | null;
    slotsBusy?: number | null;
    slotsTotal?: number | null;
    tokPerSec?: number | null;
    reason?: string;
  };
}

export interface DockerContainerStats {
  id: string;
  name: string;
  status: string;
  cpuPercent: number | null;
  memoryUsedMb: number | null;
  memoryLimitMb: number | null;
  netRxMb: number | null;
  netTxMb: number | null;
  blockReadMb: number | null;
  blockWriteMb: number | null;
  pids: number | null;
}

export interface ServersOverviewResponse {
  services: {
    postgres?: ServiceHealthInfo;
    redis?: ServiceHealthInfo;
    controlPlane?: ServiceHealthInfo;
    gateway?: ServiceHealthInfo;
    engine?: ServiceHealthInfo;
    [key: string]: ServiceHealthInfo | undefined;
  };
  nodes: ServerNode[];
  dockerContainers?: DockerContainerStats[];
  interServiceLatencies?: InterServiceLatencies;
  serviceBreakdown?: ServiceConsumptionBreakdown;
  timestamp?: string;
}

export interface JwtPayload {
  sub?: string;
  email?: string;
  role?: UserRole;
  exp?: number;
}

export interface UserConfig {
  userId: string;
  enableRelicAgent: boolean;
  systemPrompt: string;
  maxTokens: number;
  updatedAt?: string;
}
