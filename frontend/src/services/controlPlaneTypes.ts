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
  plan?: PlanId;
  createdAt?: string;
  lastSeenAt?: string;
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
}

export interface ModelsPolicy {
  enabledModels: string[];
  globalRecommended: string[];
  recommendedByUser: Record<string, string[]>;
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
  requestsCount: number;
  avgTokPerSec: number;
  avgLatencyMs: number;
}

export interface AnalyticsSummary {
  totalPromptTokens?: number;
  totalCompletionTokens?: number;
  totalTokens?: number;
  totalRequests?: number;
  avgTokPerSec?: number;
  avgLatencyMs?: number;
  activeUsersCount?: number;
  perUserUsage?: UserUsageSummary[];
  myUsage?: UserUsageSummary;
}

export interface JwtPayload {
  sub?: string;
  email?: string;
  role?: UserRole;
  exp?: number;
}
