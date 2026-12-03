using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed class QuotaService
{
    private readonly IQuotaStore _store;

    private static readonly Dictionary<string, Plan> Plans = new(StringComparer.OrdinalIgnoreCase)
    {
        ["pro"] = new Plan { Id = "pro", Name = "Pro", TokensPerPeriod = 500_000, PriceCents = 1900, Currency = "USD" },
        ["enterprise"] = new Plan { Id = "enterprise", Name = "Enterprise", TokensPerPeriod = 5_000_000, PriceCents = 7900, Currency = "USD" }
    };

    public QuotaService(IQuotaStore store)
    {
        _store = store;
    }

    private static bool IsAdmin(User u) => string.Equals(u.Role, "admin", StringComparison.OrdinalIgnoreCase);

    private static long ResolveLimit(Subscription sub)
    {
        if (sub.CustomQuotaLimit.HasValue) return Math.Max(0, sub.CustomQuotaLimit.Value);
        return Plans.TryGetValue(sub.PlanId, out var plan) ? plan.TokensPerPeriod : 0;
    }

    private Subscription EnsureCurrentPeriod(User user)
    {
        var now = DateTimeOffset.UtcNow;
        return _store.EnsureAndGet(user, () =>
        {
            var hasPlan = Plans.ContainsKey(user.Plan ?? string.Empty);
            return new Subscription
            {
                Id = $"sub_{Guid.NewGuid():N}"[..16],
                UserId = user.Id,
                PlanId = hasPlan ? (user.Plan ?? string.Empty).ToLowerInvariant() : "none",
                Status = hasPlan && user.ActiveAccount ? "active" : "inactive",
                PeriodStart = now,
                PeriodEnd = now.AddMonths(1),
                TokensUsed = 0
            };
        });
    }

    public ServiceResult GetSubscriptionMe(User caller)
    {
        var sub = EnsureCurrentPeriod(caller);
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

    public ServiceResult CheckAndCapQuota(User caller, int requestedMaxTokens)
    {
        if (IsAdmin(caller))
            return new ServiceResult(200, new { allowed = true, exempt = true, cappedMaxTokens = Math.Max(1, requestedMaxTokens) });

        var sub = EnsureCurrentPeriod(caller);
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

    public ServiceResult ConsumeTokensAtomic(User caller, long totalTokens)
    {
        var delta = Math.Max(0, totalTokens);
        var sub = EnsureCurrentPeriod(caller);
        var limit = ResolveLimit(sub);
        var admin = IsAdmin(caller);

        if (!admin && (!string.Equals(sub.Status, "active", StringComparison.OrdinalIgnoreCase) || limit <= 0))
            return new ServiceResult(402, new { code = "no_active_plan", error = "Plan inactivo.", resetAt = sub.PeriodEnd });

        if (!_store.TryConsumeTokensAtomic(caller.Id, delta, limit, admin, out var updated))
        {
            return new ServiceResult(402, new { code = "quota_exceeded", error = "Cuota mensual agotada.", used = updated.TokensUsed, limit, resetAt = updated.PeriodEnd });
        }

        return new ServiceResult(200, new { used = updated.TokensUsed, limit, remaining = Math.Max(0, limit - updated.TokensUsed), resetAt = updated.PeriodEnd });
    }

    public ServiceResult AdjustUserQuota(User caller, string targetUserId, long? customLimit, bool resetUsed)
    {
        if (!IsAdmin(caller))
            return new ServiceResult(403, new { error = "Admin role required." });

        var sub = _store.GetByUserId(targetUserId);
        if (sub is null)
        {
            var now = DateTimeOffset.UtcNow;
            sub = new Subscription
            {
                Id = $"sub_{Guid.NewGuid():N}"[..16],
                UserId = targetUserId,
                PlanId = "pro",
                Status = "active",
                PeriodStart = now,
                PeriodEnd = now.AddMonths(1)
            };
        }
        if (customLimit.HasValue) sub.CustomQuotaLimit = Math.Max(0, customLimit.Value);
        if (resetUsed) sub.TokensUsed = 0;
        _store.Save(sub);
        return new ServiceResult(200, sub);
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

        if (!_store.TryMarkWebhookProcessed(eventId))
            return new ServiceResult(200, new { ok = true, duplicate = true });

        var now = DateTimeOffset.UtcNow;
        var sub = _store.GetByUserId(userId) ?? new Subscription
        {
            Id = $"sub_{Guid.NewGuid():N}"[..16],
            UserId = userId,
            PeriodStart = now,
            PeriodEnd = now.AddMonths(1)
        };
        if (!string.IsNullOrWhiteSpace(planId)) sub.PlanId = planId.Trim().ToLowerInvariant();
        sub.Status = string.IsNullOrWhiteSpace(status) ? "active" : status.Trim().ToLowerInvariant();
        if (sub.Status == "active") { sub.PeriodStart = now; sub.PeriodEnd = now.AddMonths(1); sub.TokensUsed = 0; }

        _store.Save(sub);
        return new ServiceResult(200, new { ok = true, duplicate = false, subscription = sub });
    }
}
