import { AnalyticsSummary, UserUsageSummary } from './controlPlaneTypes';

type RawPerUser = Partial<UserUsageSummary> & {
  requestsCount?: number;
  totalPromptTokens?: number;
  totalCompletionTokens?: number;
};

export type RawAnalyticsSummary = AnalyticsSummary & {
  totalPromptTokens?: number;
  totalCompletionTokens?: number;
  perUserUsage?: RawPerUser[];
  global?: {
    totalRequests?: number;
    promptTokens?: number;
    completionTokens?: number;
    totalPromptTokens?: number;
    totalCompletionTokens?: number;
    totalTokens?: number;
    avgLatencyMs?: number;
    avgTokPerSec?: number;
    activeUsersCount?: number;
  };
  perUser?: RawPerUser[];
};

export function normalizeAnalyticsSummary(raw: RawAnalyticsSummary): AnalyticsSummary {
  const g = raw.global;
  const rawPerUser = raw.perUser ?? raw.perUserUsage;

  const perUser: UserUsageSummary[] | undefined = Array.isArray(rawPerUser)
    ? rawPerUser.map((u) => {
        const promptTokens = u.promptTokens ?? u.totalPromptTokens ?? 0;
        const completionTokens = u.completionTokens ?? u.totalCompletionTokens ?? 0;
        const totalTokens = u.totalTokens ?? promptTokens + completionTokens;
        return {
          userId: u.userId ?? '',
          email: u.email,
          name: u.name,
          role: u.role,
          activeAccount: u.activeAccount ?? true,
          promptTokens,
          completionTokens,
          totalTokens,
          totalRequests: u.totalRequests ?? u.requestsCount ?? 0,
          avgTokPerSec: u.avgTokPerSec ?? 0,
          avgLatencyMs: u.avgLatencyMs ?? 0,
        };
      })
    : undefined;

  const promptTokens =
    raw.promptTokens ?? raw.totalPromptTokens ?? g?.promptTokens ?? g?.totalPromptTokens;
  const completionTokens =
    raw.completionTokens ??
    raw.totalCompletionTokens ??
    g?.completionTokens ??
    g?.totalCompletionTokens;
  const totalTokens =
    raw.totalTokens ??
    g?.totalTokens ??
    (promptTokens !== undefined || completionTokens !== undefined
      ? (promptTokens ?? 0) + (completionTokens ?? 0)
      : undefined);

  return {
    promptTokens,
    completionTokens,
    totalTokens,
    totalRequests: raw.totalRequests ?? g?.totalRequests,
    avgLatencyMs: raw.avgLatencyMs ?? g?.avgLatencyMs,
    avgTokPerSec: raw.avgTokPerSec ?? g?.avgTokPerSec,
    activeUsersCount: raw.activeUsersCount ?? g?.activeUsersCount ?? perUser?.length,
    perUser,
    myUsage: raw.myUsage,
  };
}
