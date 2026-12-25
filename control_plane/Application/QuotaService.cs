using ControlPlane.Domain;
using ControlPlane.Infrastructure.Postgres;

namespace ControlPlane.Application;

public sealed class QuotaService
{
    private readonly IQuotaStore _store;
    private readonly IAuditRepository? _audit;
    private readonly IUserRepository? _users;

    public QuotaService(IQuotaStore store, IAuditRepository? audit = null, IUserRepository? users = null)
    {
        _store = store;
        _audit = audit;
        _users = users;
    }

    private static bool IsAdmin(User u) => string.Equals(u.Role, "admin", StringComparison.OrdinalIgnoreCase);

    private static long? EffectiveLimit(User user) => IsAdmin(user) ? null : user.TokenLimit;

    private Subscription EnsureCurrentPeriod(User user)
    {
        var now = DateTimeOffset.UtcNow;
        return _store.EnsureAndGet(user, () => new Subscription
        {
            Id = $"sub_{Guid.NewGuid():N}"[..16],
            UserId = user.Id,
            PeriodStart = now,
            PeriodEnd = now.AddMonths(1),
            TokensUsed = 0
        });
    }

    private Task<Subscription> EnsureCurrentPeriodAsync(User user, CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        return _store.EnsureAndGetAsync(user, () => new Subscription
        {
            Id = $"sub_{Guid.NewGuid():N}"[..16],
            UserId = user.Id,
            PeriodStart = now,
            PeriodEnd = now.AddMonths(1),
            TokensUsed = 0
        }, ct);
    }

    public async Task<ServiceResult> CheckAndCapQuotaAsync(User caller, int requestedMaxTokens, CancellationToken ct = default)
    {
        if (IsAdmin(caller))
            return new ServiceResult(200, new { allowed = true, exempt = true, unlimited = true, cappedMaxTokens = Math.Max(1, requestedMaxTokens) });

        var limit = caller.TokenLimit;
        if (limit is null)
            return new ServiceResult(200, new { allowed = true, exempt = false, unlimited = true, cappedMaxTokens = Math.Max(1, requestedMaxTokens) });

        var sub = await EnsureCurrentPeriodAsync(caller, ct);
        var remaining = Math.Max(0, limit.Value - sub.TokensUsed);
        if (remaining <= 0)
            return new ServiceResult(402, new { code = "quota_exceeded", error = "Has alcanzado el límite de tokens asignado por el administrador.", resetAt = sub.PeriodEnd });

        var capped = (int)Math.Min(Math.Max(1, requestedMaxTokens), remaining);
        return new ServiceResult(200, new { allowed = true, exempt = false, unlimited = false, remaining, cappedMaxTokens = capped, resetAt = sub.PeriodEnd });
    }

    public async Task<ServiceResult> ReserveTokensAtomicAsync(
        User caller, long requestedTokens, string? referenceId, bool capToRemaining = false, CancellationToken ct = default)
    {
        if (requestedTokens < 0)
            return new ServiceResult(400, new { error = "requestedTokens must be non-negative." });

        var effectiveRef = string.IsNullOrWhiteSpace(referenceId)
            ? (capToRemaining ? $"pre_{Guid.NewGuid():N}"[..16] : string.Empty)
            : referenceId.Trim();

        if (string.IsNullOrWhiteSpace(effectiveRef))
            return new ServiceResult(400, new { error = "referenceId is required." });

        if (_store is not PostgresQuotaStore pgStore)
            return new ServiceResult(501, new { error = "Atomic quota reservations require PostgresQuotaStore." });

        var limit = EffectiveLimit(caller);
        var res = await pgStore.TryReserveTokensAtomicAsync(
            caller.Id, requestedTokens, limit, IsAdmin(caller), effectiveRef, capToRemaining, ct);
        if (!res.Allowed)
        {
            return new ServiceResult(402, new
            {
                code = "quota_exceeded",
                error = "Has alcanzado el límite de tokens asignado por el administrador.",
                used = res.Subscription.TokensUsed,
                limit,
                resetAt = res.Subscription.PeriodEnd
            });
        }

        var remaining = limit.HasValue ? Math.Max(0, limit.Value - res.Subscription.TokensUsed) : (long?)null;
        return new ServiceResult(200, new
        {
            allowed = true,
            exempt = IsAdmin(caller),
            unlimited = limit is null,
            reserved = res.ReservedTokens,
            cappedMaxTokens = res.ReservedTokens,
            used = res.Subscription.TokensUsed,
            limit,
            remaining,
            resetAt = res.Subscription.PeriodEnd,
            referenceId = effectiveRef,
            idempotentReplay = res.IdempotentReplay
        });
    }

    public ServiceResult GetSubscriptionMe(User caller)
    {
        var sub = EnsureCurrentPeriod(caller);
        var limit = EffectiveLimit(caller);
        var remaining = limit.HasValue ? Math.Max(0, limit.Value - sub.TokensUsed) : (long?)null;
        var pctUsed = limit is > 0
            ? Math.Min(100, Math.Round((double)sub.TokensUsed * 100.0 / limit.Value, 1))
            : (double?)null;
        return new ServiceResult(200, new
        {
            status = "active",
            used = sub.TokensUsed,
            limit,
            remaining,
            pctUsed,
            resetAt = sub.PeriodEnd,
            exempt = IsAdmin(caller),
            unlimited = limit is null
        });
    }

    public ServiceResult CheckAndCapQuota(User caller, int requestedMaxTokens)
    {
        if (IsAdmin(caller))
            return new ServiceResult(200, new { allowed = true, exempt = true, unlimited = true, cappedMaxTokens = Math.Max(1, requestedMaxTokens) });

        var limit = caller.TokenLimit;
        if (limit is null)
            return new ServiceResult(200, new { allowed = true, exempt = false, unlimited = true, cappedMaxTokens = Math.Max(1, requestedMaxTokens) });

        var sub = EnsureCurrentPeriod(caller);
        var remaining = Math.Max(0, limit.Value - sub.TokensUsed);
        if (remaining <= 0)
            return new ServiceResult(402, new { code = "quota_exceeded", error = "Has alcanzado el límite de tokens asignado por el administrador.", resetAt = sub.PeriodEnd });

        var capped = (int)Math.Min(Math.Max(1, requestedMaxTokens), remaining);
        return new ServiceResult(200, new { allowed = true, exempt = false, unlimited = false, remaining, cappedMaxTokens = capped, resetAt = sub.PeriodEnd });
    }

    public ServiceResult ConsumeTokensAtomic(User caller, long totalTokens)
    {
        if (totalTokens < 0)
            return new ServiceResult(400, new { error = "totalTokens must be non-negative." });

        var limit = EffectiveLimit(caller);

        if (!_store.TryConsumeTokensAtomic(caller.Id, totalTokens, limit, IsAdmin(caller), out var updated))
        {
            return new ServiceResult(402, new { code = "quota_exceeded", error = "Límite de tokens agotado.", used = updated.TokensUsed, limit, resetAt = updated.PeriodEnd });
        }

        return new ServiceResult(200, new
        {
            used = updated.TokensUsed,
            limit,
            remaining = limit.HasValue ? Math.Max(0, limit.Value - updated.TokensUsed) : (long?)null,
            resetAt = updated.PeriodEnd,
            unlimited = limit is null
        });
    }

    public ServiceResult ReserveTokensAtomic(User caller, long requestedTokens, string? referenceId, bool capToRemaining = false)
    {
        if (requestedTokens < 0)
            return new ServiceResult(400, new { error = "requestedTokens must be non-negative." });

        var effectiveRef = string.IsNullOrWhiteSpace(referenceId)
            ? (capToRemaining ? $"pre_{Guid.NewGuid():N}"[..16] : string.Empty)
            : referenceId.Trim();

        if (string.IsNullOrWhiteSpace(effectiveRef))
            return new ServiceResult(400, new { error = "referenceId is required." });

        if (_store is not PostgresQuotaStore pgStore)
            return new ServiceResult(501, new { error = "Atomic quota reservations require PostgresQuotaStore." });

        var limit = EffectiveLimit(caller);
        if (!pgStore.TryReserveTokensAtomic(caller.Id, requestedTokens, limit, IsAdmin(caller), effectiveRef, capToRemaining, out var res))
        {
            return new ServiceResult(402, new
            {
                code = "quota_exceeded",
                error = "Has alcanzado el límite de tokens asignado por el administrador.",
                used = res.Subscription.TokensUsed,
                limit,
                resetAt = res.Subscription.PeriodEnd
            });
        }

        var remaining = limit.HasValue ? Math.Max(0, limit.Value - res.Subscription.TokensUsed) : (long?)null;
        return new ServiceResult(200, new
        {
            allowed = true,
            exempt = IsAdmin(caller),
            unlimited = limit is null,
            reserved = res.ReservedTokens,
            cappedMaxTokens = res.ReservedTokens,
            used = res.Subscription.TokensUsed,
            limit,
            remaining,
            resetAt = res.Subscription.PeriodEnd,
            referenceId = effectiveRef,
            idempotentReplay = res.IdempotentReplay
        });
    }

    public ServiceResult SettleReservationAtomic(User caller, string? referenceId, long actualTokens)
    {
        if (string.IsNullOrWhiteSpace(referenceId))
            return new ServiceResult(400, new { error = "referenceId is required." });

        if (actualTokens < 0)
            return new ServiceResult(400, new { error = "actualTokens must be non-negative." });

        if (_store is not PostgresQuotaStore pgStore)
            return new ServiceResult(501, new { error = "Atomic quota settlements require PostgresQuotaStore." });

        var limit = EffectiveLimit(caller);
        if (!pgStore.SettleReservationAtomic(caller.Id, referenceId, actualTokens, limit, out var res) || !res.Found || res.Subscription is null)
        {
            return new ServiceResult(404, new { error = "Reservation not found.", code = "reservation_not_found" });
        }

        return new ServiceResult(200, new
        {
            settled = true,
            referenceId = referenceId.Trim(),
            reservedTokens = res.ReservedTokens,
            actualTokens = res.ActualTokens,
            delta = res.Delta,
            used = res.Subscription.TokensUsed,
            limit,
            remaining = limit.HasValue ? Math.Max(0, limit.Value - res.Subscription.TokensUsed) : (long?)null,
            resetAt = res.Subscription.PeriodEnd,
            idempotentReplay = res.IdempotentReplay
        });
    }

    public ServiceResult AdjustUserQuota(
        User caller,
        string targetUserId,
        long? deltaTokens,
        long? tokenLimit,
        bool clearTokenLimit,
        bool resetUsed,
        string? reason = null,
        string? referenceId = null,
        string? ipAddress = null)
    {
        if (!IsAdmin(caller))
            return new ServiceResult(403, new { error = "Admin role required." });

        if (string.IsNullOrWhiteSpace(targetUserId))
            return new ServiceResult(400, new { error = "targetUserId is required." });

        if (!deltaTokens.HasValue && !tokenLimit.HasValue && !clearTokenLimit && !resetUsed)
            return new ServiceResult(400, new { error = "At least one adjustment (deltaTokens, tokenLimit, clearTokenLimit, or resetUsed) is required." });

        var effectiveReason = string.IsNullOrWhiteSpace(reason) ? "admin_adjustment" : reason.Trim();
        var effectiveRef = string.IsNullOrWhiteSpace(referenceId) ? Guid.NewGuid().ToString("N") : referenceId.Trim();

        var result = _store.AdjustQuotaWithLedger(
            targetUserId,
            deltaTokens,
            tokenLimit,
            clearTokenLimit,
            resetUsed,
            effectiveReason,
            caller.Id,
            effectiveRef);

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
                Detail = $"delta={result.LedgerEntry.Delta}, balanceBefore={result.LedgerEntry.BalanceBefore}, balanceAfter={result.LedgerEntry.BalanceAfter}, resetUsed={resetUsed}, reason={effectiveReason}, referenceId={effectiveRef}"
            });
        }

        var sub = result.Subscription;
        var target = _users?.GetById(targetUserId);
        var limit = target?.TokenLimit;
        return new ServiceResult(200, new
        {
            id = sub.Id,
            userId = sub.UserId,
            periodStart = sub.PeriodStart,
            periodEnd = sub.PeriodEnd,
            tokensUsed = sub.TokensUsed,
            limit,
            remaining = limit.HasValue ? Math.Max(0, limit.Value - sub.TokensUsed) : (long?)null,
            idempotentReplay = result.IdempotentReplay,
            subscription = sub,
            ledgerEntry = result.LedgerEntry
        });
    }
}
