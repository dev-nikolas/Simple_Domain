using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed class QuotaService
{
    private readonly IQuotaStore _store;
    private readonly IAuditRepository? _audit;

    private static readonly Dictionary<string, Plan> Plans = new(StringComparer.OrdinalIgnoreCase)
    {
        ["pro"] = new Plan { Id = "pro", Name = "Pro", TokensPerPeriod = 500_000, PriceCents = 1900, Currency = "USD" },
        ["enterprise"] = new Plan { Id = "enterprise", Name = "Enterprise", TokensPerPeriod = 5_000_000, PriceCents = 7900, Currency = "USD" }
    };

    public QuotaService(IQuotaStore store, IAuditRepository? audit = null)
    {
        _store = store;
        _audit = audit;
    }

    private static bool IsAdmin(User u) => string.Equals(u.Role, "admin", StringComparison.OrdinalIgnoreCase);

    private static bool IsCloudBillingEnabled() =>
        string.Equals(Environment.GetEnvironmentVariable("ENABLE_CLOUD_BILLING"), "true", StringComparison.OrdinalIgnoreCase);

    private static long GetPlanLimit(string? planId) =>
        !string.IsNullOrWhiteSpace(planId) && Plans.TryGetValue(planId, out var plan)
            ? plan.TokensPerPeriod
            : 0;

    private static long ResolveLimit(Subscription sub)
    {
        if (sub.CustomQuotaLimit.HasValue) return Math.Max(0, sub.CustomQuotaLimit.Value);
        return GetPlanLimit(sub.PlanId);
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
        var isFreeOrNone =
            string.Equals(sub.PlanId, "free", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(sub.PlanId, "none", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(caller.Plan, "free", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(caller.Plan, "none", StringComparison.OrdinalIgnoreCase);

        if (!IsCloudBillingEnabled() && isFreeOrNone)
        {
            return new ServiceResult(200, new
            {
                allowed = true,
                exempt = true,
                cloudBillingEnabled = false,
                cappedMaxTokens = Math.Max(1, requestedMaxTokens),
                resetAt = sub.PeriodEnd
            });
        }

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

    public ServiceResult AdjustUserQuota(
        User caller,
        string targetUserId,
        long? deltaTokens,
        long? customLimit,
        bool resetUsed,
        string? reason = null,
        string? referenceId = null,
        string? ipAddress = null)
    {
        if (!IsAdmin(caller))
            return new ServiceResult(403, new { error = "Admin role required." });

        if (string.IsNullOrWhiteSpace(targetUserId))
            return new ServiceResult(400, new { error = "targetUserId is required." });

        if (!deltaTokens.HasValue && !customLimit.HasValue && !resetUsed)
            return new ServiceResult(400, new { error = "At least one adjustment (deltaTokens, customQuotaLimit, or resetUsed) is required." });

        var effectiveReason = string.IsNullOrWhiteSpace(reason) ? "admin_adjustment" : reason.Trim();
        var effectiveRef = string.IsNullOrWhiteSpace(referenceId) ? Guid.NewGuid().ToString("N") : referenceId.Trim();

        var result = _store.AdjustQuotaWithLedger(
            targetUserId,
            deltaTokens,
            customLimit,
            resetUsed,
            effectiveReason,
            caller.Id,
            effectiveRef,
            GetPlanLimit);

        if (result is null)
            return new ServiceResult(404, new { error = "User not found." });

        if (!result.IdempotentReplay)
        {
            _audit?.Append(new AuditEntry
            {
                Id = $"aud_{Guid.NewGuid():N}"[..16],
                Timestamp = DateTimeOffset.UtcNow,
                Action = "admin.quota.adjust",
                ActorId = caller.Id,
                TargetId = targetUserId,
                IpAddress = ipAddress,
                Success = true,
                Detail = $"delta={result.LedgerEntry.Delta}, balanceBefore={result.LedgerEntry.BalanceBefore}, balanceAfter={result.LedgerEntry.BalanceAfter}, customLimit={result.Subscription.CustomQuotaLimit}, resetUsed={resetUsed}, reason={effectiveReason}, referenceId={effectiveRef}"
            });
        }

        var sub = result.Subscription;
        var limit = ResolveLimit(sub);
        return new ServiceResult(200, new
        {
            id = sub.Id,
            userId = sub.UserId,
            planId = sub.PlanId,
            status = sub.Status,
            periodStart = sub.PeriodStart,
            periodEnd = sub.PeriodEnd,
            tokensUsed = sub.TokensUsed,
            customQuotaLimit = sub.CustomQuotaLimit,
            limit,
            remaining = Math.Max(0, limit - sub.TokensUsed),
            idempotentReplay = result.IdempotentReplay,
            subscription = sub,
            ledgerEntry = result.LedgerEntry
        });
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
