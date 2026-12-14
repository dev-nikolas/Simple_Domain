using ControlPlane.Domain;
using ControlPlane.Infrastructure.Postgres;

namespace ControlPlane.Application;

public sealed class AnalyticsService
{
    private readonly IUsageRepository _usage;
    private readonly IUserRepository _users;
    private readonly QuotaService? _quota;

    public AnalyticsService(IUsageRepository usage, IUserRepository users, QuotaService? quota = null)
    {
        _usage = usage;
        _users = users;
        _quota = quota;
    }

    public ServiceResult RecordUsage(
        User caller,
        string? requestedUserId,
        string? modelId,
        long promptTokens,
        long completionTokens,
        double latencyMs,
        double tokPerSec,
        string? origin = null,
        string? provider = null)
    {
        if (!caller.ActiveAccount && !string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase))
            return new ServiceResult(403, new { error = "Account is inactive." });

        if (string.IsNullOrWhiteSpace(modelId))
            return new ServiceResult(400, new { error = "modelId is required." });

        var targetUserId = string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(requestedUserId)
            ? requestedUserId
            : caller.Id;

        var ev = new UsageEvent
        {
            Id = $"evt_{Guid.NewGuid():N}"[..16],
            UserId = targetUserId,
            ModelId = modelId.Trim(),
            PromptTokens = promptTokens,
            CompletionTokens = completionTokens,
            LatencyMs = latencyMs,
            TokPerSec = tokPerSec,
            Origin = string.IsNullOrWhiteSpace(origin) ? "local" : origin.Trim().ToLowerInvariant(),
            Provider = string.IsNullOrWhiteSpace(provider) ? "relic_local" : provider.Trim().ToLowerInvariant(),
            Timestamp = DateTimeOffset.UtcNow
        };
        _usage.Append(ev);
        var totalTokens = promptTokens + completionTokens;
        if (_quota is not null && totalTokens > 0)
        {
            var targetUser = targetUserId == caller.Id ? caller : _users.GetById(targetUserId);
            if (targetUser is not null)
            {
                _quota.ConsumeTokensAtomic(targetUser, totalTokens);
            }
        }
        return new ServiceResult(201, ev);
    }

    public ServiceResult GetSummary(User caller)
    {
        if (!caller.ActiveAccount && !string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase))
            return new ServiceResult(403, new { error = "Account is inactive." });

        var isPrivileged = string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase)
            || string.Equals(caller.Role, "analyst", StringComparison.OrdinalIgnoreCase);

        if (!isPrivileged)
        {
            var mine = _usage.GetAll().Where(e => e.UserId == caller.Id).ToList();
            var myPrompt = mine.Sum(e => e.PromptTokens);
            var myCompletion = mine.Sum(e => e.CompletionTokens);
            return new ServiceResult(200, new
            {
                totalRequests = mine.Count,
                promptTokens = myPrompt,
                completionTokens = myCompletion,
                totalTokens = myPrompt + myCompletion,
                avgLatencyMs = mine.Count > 0 ? Math.Round(mine.Average(e => e.LatencyMs), 2) : 0,
                avgTokPerSec = mine.Count > 0 ? Math.Round(mine.Average(e => e.TokPerSec), 2) : 0,
                activeUsersCount = caller.ActiveAccount ? 1 : 0,
                perUser = Array.Empty<object>()
            });
        }

        var users = _users.GetAll();
        var activeUsersCount = users.Count(u => u.ActiveAccount);

        if (_usage is PostgresUsageRepository pgUsage)
        {
            var (pgRequests, pgPrompt, pgCompletion, pgAvgLat, pgAvgTps) = pgUsage.GetGlobalAggregate();
            var perUserAggs = pgUsage.GetUserAggregates();

            var pgPerUser = users.Select(u =>
            {
                perUserAggs.TryGetValue(u.Id, out var agg);
                var reqs = agg?.TotalRequests ?? 0;
                var pt = agg?.PromptTokens ?? 0;
                var ct = agg?.CompletionTokens ?? 0;
                return new
                {
                    userId = u.Id,
                    email = u.Email,
                    name = u.Name,
                    role = u.Role,
                    activeAccount = u.ActiveAccount,
                    totalRequests = reqs,
                    promptTokens = pt,
                    completionTokens = ct,
                    totalTokens = pt + ct,
                    avgLatencyMs = agg?.AvgLatencyMs ?? 0,
                    avgTokPerSec = agg?.AvgTokPerSec ?? 0
                };
            }).ToList();

            var allEvents = pgUsage.GetAll();
            return new ServiceResult(200, new
            {
                totalRequests = pgRequests,
                promptTokens = pgPrompt,
                completionTokens = pgCompletion,
                totalTokens = pgPrompt + pgCompletion,
                avgLatencyMs = pgAvgLat,
                avgTokPerSec = pgAvgTps,
                activeUsersCount,
                perUser = pgPerUser,
                byOrigin = GroupUsageBy(allEvents, e => string.IsNullOrWhiteSpace(e.Origin) ? "local" : e.Origin),
                byProvider = GroupUsageBy(allEvents, e => string.IsNullOrWhiteSpace(e.Provider) ? "relic_local" : e.Provider)
            });
        }

        var events = _usage.GetAll();
        var totalPromptTokens = events.Sum(e => e.PromptTokens);
        var totalCompletionTokens = events.Sum(e => e.CompletionTokens);
        var totalTokens = totalPromptTokens + totalCompletionTokens;
        var avgLatencyMs = events.Count > 0 ? Math.Round(events.Average(e => e.LatencyMs), 2) : 0;
        var avgTokPerSec = events.Count > 0 ? Math.Round(events.Average(e => e.TokPerSec), 2) : 0;

        var perUser = users.Select(u =>
        {
            var uEvents = events.Where(e => e.UserId == u.Id).ToList();
            var uPromptTokens = uEvents.Sum(e => e.PromptTokens);
            var uCompletionTokens = uEvents.Sum(e => e.CompletionTokens);
            return new
            {
                userId = u.Id,
                email = u.Email,
                name = u.Name,
                role = u.Role,
                activeAccount = u.ActiveAccount,
                totalRequests = uEvents.Count,
                promptTokens = uPromptTokens,
                completionTokens = uCompletionTokens,
                totalTokens = uPromptTokens + uCompletionTokens,
                avgLatencyMs = uEvents.Count > 0 ? Math.Round(uEvents.Average(e => e.LatencyMs), 2) : 0,
                avgTokPerSec = uEvents.Count > 0 ? Math.Round(uEvents.Average(e => e.TokPerSec), 2) : 0
            };
        }).ToList();

        return new ServiceResult(200, new
        {
            totalRequests = events.Count,
            promptTokens = totalPromptTokens,
            completionTokens = totalCompletionTokens,
            totalTokens,
            avgLatencyMs,
            avgTokPerSec,
            activeUsersCount,
            perUser,
            byOrigin = GroupUsageBy(events, e => string.IsNullOrWhiteSpace(e.Origin) ? "local" : e.Origin),
            byProvider = GroupUsageBy(events, e => string.IsNullOrWhiteSpace(e.Provider) ? "relic_local" : e.Provider)
        });
    }

    public ServiceResult GetUserAnalyticsMe(User caller)
    {
        if (!caller.ActiveAccount && !string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase))
            return new ServiceResult(403, new { error = "Account is inactive." });

        var mine = _usage.GetAll().Where(e => e.UserId == caller.Id).ToList();
        var byModel = mine
            .GroupBy(e => string.IsNullOrWhiteSpace(e.ModelId) ? "default" : e.ModelId)
            .Select(g => new
            {
                modelId = g.Key,
                requests = g.Count(),
                promptTokens = g.Sum(x => x.PromptTokens),
                completionTokens = g.Sum(x => x.CompletionTokens),
                totalTokens = g.Sum(x => x.PromptTokens + x.CompletionTokens),
                avgLatencyMs = Math.Round(g.Average(x => x.LatencyMs), 2),
                avgTokPerSec = Math.Round(g.Average(x => x.TokPerSec), 2)
            })
            .OrderByDescending(x => x.totalTokens)
            .ToList();

        return new ServiceResult(200, new
        {
            totalRequests = mine.Count,
            promptTokens = mine.Sum(e => e.PromptTokens),
            completionTokens = mine.Sum(e => e.CompletionTokens),
            totalTokens = mine.Sum(e => e.PromptTokens + e.CompletionTokens),
            avgLatencyMs = mine.Count > 0 ? Math.Round(mine.Average(e => e.LatencyMs), 2) : 0,
            avgTokPerSec = mine.Count > 0 ? Math.Round(mine.Average(e => e.TokPerSec), 2) : 0,
            byModel,
            byOrigin = GroupUsageBy(mine, e => string.IsNullOrWhiteSpace(e.Origin) ? "local" : e.Origin),
            byProvider = GroupUsageBy(mine, e => string.IsNullOrWhiteSpace(e.Provider) ? "relic_local" : e.Provider)
        });
    }

    private static List<object> GroupUsageBy(List<UsageEvent> events, Func<UsageEvent, string> keySelector) =>
        events
            .GroupBy(keySelector, StringComparer.OrdinalIgnoreCase)
            .Select(g => (object)new
            {
                key = g.Key.ToLowerInvariant(),
                totalRequests = g.Count(),
                promptTokens = g.Sum(x => x.PromptTokens),
                completionTokens = g.Sum(x => x.CompletionTokens),
                totalTokens = g.Sum(x => x.PromptTokens + x.CompletionTokens)
            })
            .ToList();
}
