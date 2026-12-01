using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed class AnalyticsService
{
    private readonly IUsageRepository _usage;
    private readonly IUserRepository _users;

    public AnalyticsService(IUsageRepository usage, IUserRepository users)
    {
        _usage = usage;
        _users = users;
    }

    public ServiceResult RecordUsage(
        User caller,
        string? requestedUserId,
        string? modelId,
        long promptTokens,
        long completionTokens,
        double latencyMs,
        double tokPerSec)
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
            Timestamp = DateTimeOffset.UtcNow
        };
        _usage.Append(ev);
        return new ServiceResult(201, ev);
    }

    public ServiceResult GetSummary(User caller)
    {
        if (!caller.ActiveAccount && !string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase))
            return new ServiceResult(403, new { error = "Account is inactive." });

        var events = _usage.GetAll();
        var isPrivileged = string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase)
            || string.Equals(caller.Role, "analyst", StringComparison.OrdinalIgnoreCase);

        if (!isPrivileged)
        {
            var mine = events.Where(e => e.UserId == caller.Id).ToList();
            return new ServiceResult(200, new
            {
                myUsage = new
                {
                    totalRequests = mine.Count,
                    totalPromptTokens = mine.Sum(e => e.PromptTokens),
                    totalCompletionTokens = mine.Sum(e => e.CompletionTokens),
                    avgLatencyMs = mine.Count > 0 ? Math.Round(mine.Average(e => e.LatencyMs), 2) : 0,
                    avgTokPerSec = mine.Count > 0 ? Math.Round(mine.Average(e => e.TokPerSec), 2) : 0
                }
            });
        }

        var users = _users.GetAll();
        var activeUsersCount = users.Count(u => u.ActiveAccount);
        var perUser = users.Select(u =>
        {
            var uEvents = events.Where(e => e.UserId == u.Id).ToList();
            return new
            {
                userId = u.Id,
                email = u.Email,
                name = u.Name,
                role = u.Role,
                activeAccount = u.ActiveAccount,
                totalRequests = uEvents.Count,
                totalPromptTokens = uEvents.Sum(e => e.PromptTokens),
                totalCompletionTokens = uEvents.Sum(e => e.CompletionTokens),
                avgLatencyMs = uEvents.Count > 0 ? Math.Round(uEvents.Average(e => e.LatencyMs), 2) : 0,
                avgTokPerSec = uEvents.Count > 0 ? Math.Round(uEvents.Average(e => e.TokPerSec), 2) : 0
            };
        });

        return new ServiceResult(200, new
        {
            global = new
            {
                totalRequests = events.Count,
                totalPromptTokens = events.Sum(e => e.PromptTokens),
                totalCompletionTokens = events.Sum(e => e.CompletionTokens),
                avgLatencyMs = events.Count > 0 ? Math.Round(events.Average(e => e.LatencyMs), 2) : 0,
                avgTokPerSec = events.Count > 0 ? Math.Round(events.Average(e => e.TokPerSec), 2) : 0
            },
            activeUsersCount,
            perUser
        });
    }

    public ServiceResult GetUserAnalyticsMe(User caller)
    {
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
            avgTokPerSec = mine.Count > 0 ? Math.Round(mine.Average(e => e.TokPerSec), 2) : 0,
            byModel
        });
    }
}
