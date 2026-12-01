using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Domain;
using ControlPlane.Infrastructure;

namespace ControlPlane.Application;

public sealed class QuotaService
{
    private readonly string _subsPath;
    private readonly string _webhooksPath;
    private readonly JsonStorage _storage;
    private readonly object _quotaLock = new();

    private static readonly Dictionary<string, Plan> Plans = new(StringComparer.OrdinalIgnoreCase)
    {
        ["pro"] = new Plan { Id = "pro", Name = "Pro", TokensPerPeriod = 500_000, PriceCents = 1900, Currency = "USD" },
        ["enterprise"] = new Plan { Id = "enterprise", Name = "Enterprise", TokensPerPeriod = 5_000_000, PriceCents = 7900, Currency = "USD" }
    };

    public QuotaService(string dataDir, JsonStorage storage)
    {
        _subsPath = Path.Combine(dataDir, "subscriptions.json");
        _webhooksPath = Path.Combine(dataDir, "webhook_events.json");
        _storage = storage;
    }

    private static bool IsAdmin(User u) => string.Equals(u.Role, "admin", StringComparison.OrdinalIgnoreCase);

    private long ResolveLimit(Subscription sub)
    {
        if (sub.CustomQuotaLimit.HasValue) return Math.Max(0, sub.CustomQuotaLimit.Value);
        return Plans.TryGetValue(sub.PlanId, out var plan) ? plan.TokensPerPeriod : 0;
    }

    private Subscription EnsureCurrentPeriod(List<Subscription> all, User user, out bool changed)
    {
        changed = false;
        var now = DateTimeOffset.UtcNow;
        var sub = all.FirstOrDefault(s => s.UserId == user.Id);
        if (sub is null)
        {
            var hasPlan = Plans.ContainsKey(user.Plan ?? string.Empty);
            sub = new Subscription
            {
                Id = $"sub_{Guid.NewGuid():N}"[..16],
                UserId = user.Id,
                PlanId = hasPlan ? (user.Plan ?? string.Empty).ToLowerInvariant() : "none",
                Status = hasPlan && user.ActiveAccount ? "active" : "inactive",
                PeriodStart = now,
                PeriodEnd = now.AddMonths(1),
                TokensUsed = 0
            };
            all.Add(sub);
            changed = true;
        }
        else if (now >= sub.PeriodEnd)
        {
            sub.PeriodStart = now;
            sub.PeriodEnd = now.AddMonths(1);
            sub.TokensUsed = 0; // Sin acumulación de saldo no usado
            changed = true;
        }
        return sub;
    }

    public ServiceResult GetSubscriptionMe(User caller)
    {
        lock (_quotaLock)
        {
            var all = _storage.ReadOrDefault(_subsPath, () => new List<Subscription>());
            var sub = EnsureCurrentPeriod(all, caller, out var changed);
            if (changed) _storage.WriteAtomic(_subsPath, all);

            var limit = ResolveLimit(sub);
            var remaining = Math.Max(0, limit - sub.TokensUsed);
            var pctUsed = limit > 0 ? Math.Min(100, Math.Round((double)sub.TokensUsed * 100.0 / limit, 1)) : 0;
            return new ServiceResult(200, new
            {
                plan = sub.PlanId,
                status = IsAdmin(caller) ? "active" : sub.Status,
                used = sub.TokensUsed,
                limit,
                remaining = IsAdmin(caller) ? long.MaxValue : remaining,
                pctUsed,
                resetAt = sub.PeriodEnd,
                exempt = IsAdmin(caller)
            });
        }
    }

    public ServiceResult CheckAndCapQuota(User caller, int requestedMaxTokens)
    {
        if (IsAdmin(caller))
            return new ServiceResult(200, new { allowed = true, exempt = true, cappedMaxTokens = Math.Max(1, requestedMaxTokens) });

        lock (_quotaLock)
        {
            var all = _storage.ReadOrDefault(_subsPath, () => new List<Subscription>());
            var sub = EnsureCurrentPeriod(all, caller, out var changed);
            if (changed) _storage.WriteAtomic(_subsPath, all);

            var limit = ResolveLimit(sub);
            if (!string.Equals(sub.Status, "active", StringComparison.OrdinalIgnoreCase) || limit <= 0)
            {
                return new ServiceResult(402, new { code = "no_active_plan", error = "Se requiere un plan activo para usar modelos en la nube.", resetAt = sub.PeriodEnd });
            }
            var remaining = Math.Max(0, limit - sub.TokensUsed);
            if (remaining <= 0)
            {
                return new ServiceResult(402, new { code = "quota_exceeded", error = "Has alcanzado el 100% de tu cuota mensual de tokens.", resetAt = sub.PeriodEnd });
            }
            var capped = (int)Math.Min(Math.Max(1, requestedMaxTokens), remaining);
            return new ServiceResult(200, new { allowed = true, exempt = false, remaining, cappedMaxTokens = capped, resetAt = sub.PeriodEnd });
        }
    }

    public ServiceResult ConsumeTokensAtomic(User caller, long totalTokens)
    {
        var delta = Math.Max(0, totalTokens);
        lock (_quotaLock)
        {
            var all = _storage.ReadOrDefault(_subsPath, () => new List<Subscription>());
            var sub = EnsureCurrentPeriod(all, caller, out _);
            var limit = ResolveLimit(sub);

            if (!IsAdmin(caller))
            {
                if (!string.Equals(sub.Status, "active", StringComparison.OrdinalIgnoreCase) || limit <= 0)
                    return new ServiceResult(402, new { code = "no_active_plan", error = "Plan inactivo.", resetAt = sub.PeriodEnd });
                if (sub.TokensUsed + delta > limit)
                {
                    sub.TokensUsed = limit;
                    _storage.WriteAtomic(_subsPath, all);
                    return new ServiceResult(402, new { code = "quota_exceeded", error = "Cuota mensual agotada.", used = sub.TokensUsed, limit, resetAt = sub.PeriodEnd });
                }
            }

            sub.TokensUsed += delta;
            _storage.WriteAtomic(_subsPath, all);
            return new ServiceResult(200, new { used = sub.TokensUsed, limit, remaining = Math.Max(0, limit - sub.TokensUsed), resetAt = sub.PeriodEnd });
        }
    }

    public ServiceResult AdjustUserQuota(User caller, string targetUserId, long? customLimit, bool resetUsed)
    {
        if (!IsAdmin(caller))
            return new ServiceResult(403, new { error = "Admin role required." });

        lock (_quotaLock)
        {
            var all = _storage.ReadOrDefault(_subsPath, () => new List<Subscription>());
            var sub = all.FirstOrDefault(s => s.UserId == targetUserId);
            if (sub is null)
            {
                var now = DateTimeOffset.UtcNow;
                sub = new Subscription { Id = $"sub_{Guid.NewGuid():N}"[..16], UserId = targetUserId, PlanId = "pro", Status = "active", PeriodStart = now, PeriodEnd = now.AddMonths(1) };
                all.Add(sub);
            }
            if (customLimit.HasValue) sub.CustomQuotaLimit = Math.Max(0, customLimit.Value);
            if (resetUsed) sub.TokensUsed = 0;
            _storage.WriteAtomic(_subsPath, all);
            return new ServiceResult(200, sub);
        }
    }

    public ServiceResult ProcessBillingWebhook(string rawBody, string? signatureHeader, string webhookSecret)
    {
        if (string.IsNullOrWhiteSpace(signatureHeader))
            return new ServiceResult(401, new { error = "Missing webhook signature." });

        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(webhookSecret));
        var expected = Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(rawBody))).ToLowerInvariant();
        var provided = signatureHeader.Trim().ToLowerInvariant().Replace("sha256=", "");
        if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(provided)))
            return new ServiceResult(401, new { error = "Invalid webhook signature." });

        using var doc = JsonDocument.Parse(rawBody);
        var root = doc.RootElement;
        var eventId = root.TryGetProperty("eventId", out var evEl) ? evEl.GetString() : null;
        var userId = root.TryGetProperty("userId", out var uEl) ? uEl.GetString() : null;
        var planId = root.TryGetProperty("planId", out var pEl) ? pEl.GetString() : null;
        var status = root.TryGetProperty("status", out var sEl) ? sEl.GetString() : "active";
        if (string.IsNullOrWhiteSpace(eventId) || string.IsNullOrWhiteSpace(userId))
            return new ServiceResult(400, new { error = "eventId and userId are required." });

        lock (_quotaLock)
        {
            var seen = _storage.ReadOrDefault(_webhooksPath, () => new HashSet<string>());
            if (seen.Contains(eventId))
                return new ServiceResult(200, new { ok = true, duplicate = true });

            var all = _storage.ReadOrDefault(_subsPath, () => new List<Subscription>());
            var now = DateTimeOffset.UtcNow;
            var sub = all.FirstOrDefault(s => s.UserId == userId);
            if (sub is null)
            {
                sub = new Subscription { Id = $"sub_{Guid.NewGuid():N}"[..16], UserId = userId, PeriodStart = now, PeriodEnd = now.AddMonths(1) };
                all.Add(sub);
            }
            if (!string.IsNullOrWhiteSpace(planId)) sub.PlanId = planId.Trim().ToLowerInvariant();
            sub.Status = string.IsNullOrWhiteSpace(status) ? "active" : status.Trim().ToLowerInvariant();
            if (sub.Status == "active") { sub.PeriodStart = now; sub.PeriodEnd = now.AddMonths(1); sub.TokensUsed = 0; }

            seen.Add(eventId);
            _storage.WriteAtomic(_subsPath, all);
            _storage.WriteAtomic(_webhooksPath, seen);
            return new ServiceResult(200, new { ok = true, duplicate = false, subscription = sub });
        }
    }
}
