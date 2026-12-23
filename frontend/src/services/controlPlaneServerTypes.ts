export type ServiceHealthStatus = 'ok' | 'degraded' | 'down' | 'unresponsive';

export interface ServerMetricsSnapshot {
  cpuPercent?: number;
  memoryUsedMb?: number;
  memoryTotalMb?: number;
  diskUsedGb?: number;
  diskTotalGb?: number;
  latencyMs?: number;
  recordedAt?: string;
  timestamp?: string;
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
  baseUrl?: string;
  role: string;
  status: 'online' | 'offline' | 'degraded' | string;
  lastSeenAt?: string;
  recordedAt?: string;
  timestamp?: string;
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
