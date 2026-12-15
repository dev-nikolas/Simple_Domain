export type UserRole = 'admin' | 'operator' | 'analyst' | 'user';

export interface ControlPlaneUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  activeAccount: boolean;
  mustChangePassword?: boolean;
  cloudAccess?: boolean;
  tokenLimit?: number | null;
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
  tokenLimit?: number | null;
  clearTokenLimit?: boolean;
  resetUsed?: boolean;
  reason?: string;
  idempotencyKey?: string;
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
