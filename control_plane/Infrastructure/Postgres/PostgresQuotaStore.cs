using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresQuotaStore : IQuotaStore
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresQuotaStore(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    private static Subscription ReadSub(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetString(0),
        UserId = reader.GetString(1),
        PlanId = reader.GetString(2),
        Status = reader.GetString(3),
        PeriodStart = reader.GetFieldValue<DateTimeOffset>(4),
        PeriodEnd = reader.GetFieldValue<DateTimeOffset>(5),
        TokensUsed = reader.GetInt64(6),
        CustomQuotaLimit = reader.IsDBNull(7) ? null : reader.GetInt64(7)
    };

    public Subscription EnsureAndGet(User user, Func<Subscription> defaultFactory)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var sub = FindSubscriptionForUpdate(conn, tx, user.Id);

        var now = DateTimeOffset.UtcNow;
        if (sub is null)
        {
            sub = defaultFactory();
            InsertOrUpdate(conn, tx, sub);
        }
        else if (now >= sub.PeriodEnd)
        {
            sub.PeriodStart = now;
            sub.PeriodEnd = now.AddMonths(1);
            sub.TokensUsed = 0;
            InsertOrUpdate(conn, tx, sub);
        }

        tx.Commit();
        return sub;
    }

    public Subscription? GetByUserId(string userId)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, plan_id, status, period_start, period_end, tokens_used, custom_quota_limit FROM subscriptions WHERE user_id = @user_id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("user_id", userId);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadSub(reader) : null;
    }

    public void Save(Subscription subscription)
    {
        using var conn = _dataSource.OpenConnection();
        InsertOrUpdate(conn, null, subscription);
    }

    public bool TryConsumeTokensAtomic(string userId, long delta, long limit, bool isAdmin, out Subscription updated)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var sub = FindSubscriptionForUpdate(conn, tx, userId);

        var now = DateTimeOffset.UtcNow;
        sub ??= new Subscription
        {
            Id = $"sub_{Guid.NewGuid():N}"[..16],
            UserId = userId,
            PlanId = "none",
            Status = "inactive",
            PeriodStart = now,
            PeriodEnd = now.AddMonths(1)
        };

        if (!isAdmin && sub.TokensUsed + delta > limit)
        {
            sub.TokensUsed = limit;
            InsertOrUpdate(conn, tx, sub);
            tx.Commit();
            updated = sub;
            return false;
        }

        sub.TokensUsed += delta;
        InsertOrUpdate(conn, tx, sub);
        tx.Commit();
        updated = sub;
        return true;
    }

    private static TokenLedgerEntry ReadLedger(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetString(0),
        UserId = reader.GetString(1),
        Delta = reader.GetInt64(2),
        BalanceBefore = reader.GetInt64(3),
        BalanceAfter = reader.GetInt64(4),
        Reason = reader.GetString(5),
        ActorId = reader.GetString(6),
        ReferenceId = reader.GetString(7),
        CreatedAt = reader.GetFieldValue<DateTimeOffset>(8)
    };

    private static TokenLedgerEntry? FindLedgerByReference(NpgsqlConnection conn, NpgsqlTransaction? tx, string referenceId)
    {
        using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, delta, balance_before, balance_after, reason, actor_id, reference_id, created_at FROM token_ledger WHERE reference_id = @reference_id LIMIT 1",
            conn, tx);
        cmd.Parameters.AddWithValue("reference_id", referenceId);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadLedger(reader) : null;
    }

    private static Subscription? FindSubscriptionForUpdate(NpgsqlConnection conn, NpgsqlTransaction tx, string userId)
    {
        using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, plan_id, status, period_start, period_end, tokens_used, custom_quota_limit FROM subscriptions WHERE user_id = @user_id FOR UPDATE",
            conn, tx);
        cmd.Parameters.AddWithValue("user_id", userId);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadSub(reader) : null;
    }

    public QuotaAdjustmentResult? AdjustQuotaWithLedger(
        string targetUserId,
        long? deltaTokens,
        long? customQuotaLimit,
        bool resetUsed,
        string reason,
        string actorId,
        string referenceId,
        Func<string, long> planLimitResolver)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        string? userPlan;
        using (var userCmd = new NpgsqlCommand("SELECT plan FROM users WHERE id = @user_id FOR UPDATE", conn, tx))
        {
            userCmd.Parameters.AddWithValue("user_id", targetUserId);
            var obj = userCmd.ExecuteScalar();
            if (obj is null || obj is DBNull)
            {
                tx.Rollback();
                return null;
            }
            userPlan = obj.ToString();
        }

        var existingLedger = FindLedgerByReference(conn, tx, referenceId);
        if (existingLedger is not null)
        {
            var existingSub = FindSubscriptionForUpdate(conn, tx, existingLedger.UserId) ?? new Subscription { UserId = existingLedger.UserId };
            tx.Commit();
            return new QuotaAdjustmentResult(existingSub, existingLedger, IdempotentReplay: true);
        }

        var now = DateTimeOffset.UtcNow;
        var sub = FindSubscriptionForUpdate(conn, tx, targetUserId) ?? new Subscription
        {
            Id = $"sub_{Guid.NewGuid():N}"[..16],
            UserId = targetUserId,
            PlanId = string.IsNullOrWhiteSpace(userPlan) ? "free" : userPlan.Trim().ToLowerInvariant(),
            Status = "inactive",
            PeriodStart = now,
            PeriodEnd = now.AddMonths(1)
        };

        static long EffectiveLimit(Subscription s, Func<string, long> resolver) =>
            s.CustomQuotaLimit.HasValue ? Math.Max(0, s.CustomQuotaLimit.Value) : resolver(s.PlanId);

        var limitBefore = EffectiveLimit(sub, planLimitResolver);
        var balanceBefore = Math.Max(0, limitBefore - sub.TokensUsed);

        if (customQuotaLimit.HasValue)
            sub.CustomQuotaLimit = Math.Max(0, customQuotaLimit.Value);

        if (deltaTokens.HasValue)
            sub.CustomQuotaLimit = Math.Max(0, EffectiveLimit(sub, planLimitResolver) + deltaTokens.Value);

        if (resetUsed)
            sub.TokensUsed = 0;

        var limitAfter = EffectiveLimit(sub, planLimitResolver);
        if (limitAfter > 0 && !string.Equals(sub.Status, "active", StringComparison.OrdinalIgnoreCase))
            sub.Status = "active";

        var balanceAfter = Math.Max(0, limitAfter - sub.TokensUsed);
        var entry = new TokenLedgerEntry
        {
            Id = $"ldg_{Guid.NewGuid():N}"[..16],
            UserId = targetUserId,
            Delta = balanceAfter - balanceBefore,
            BalanceBefore = balanceBefore,
            BalanceAfter = balanceAfter,
            Reason = reason,
            ActorId = actorId,
            ReferenceId = referenceId,
            CreatedAt = now
        };

        InsertOrUpdate(conn, tx, sub);

        using var ins = new NpgsqlCommand("""
            INSERT INTO token_ledger (id, user_id, delta, balance_before, balance_after, reason, actor_id, reference_id, created_at)
            VALUES (@id, @user_id, @delta, @balance_before, @balance_after, @reason, @actor_id, @reference_id, @created_at)
            ON CONFLICT (reference_id) DO NOTHING;
            """, conn, tx);
        ins.Parameters.AddWithValue("id", entry.Id);
        ins.Parameters.AddWithValue("user_id", entry.UserId);
        ins.Parameters.AddWithValue("delta", entry.Delta);
        ins.Parameters.AddWithValue("balance_before", entry.BalanceBefore);
        ins.Parameters.AddWithValue("balance_after", entry.BalanceAfter);
        ins.Parameters.AddWithValue("reason", entry.Reason);
        ins.Parameters.AddWithValue("actor_id", entry.ActorId);
        ins.Parameters.AddWithValue("reference_id", entry.ReferenceId);
        ins.Parameters.AddWithValue("created_at", entry.CreatedAt);

        if (ins.ExecuteNonQuery() == 0)
        {
            tx.Rollback();
            var conflictLedger = FindLedgerByReference(conn, null, referenceId)!;
            var conflictSub = GetByUserId(conflictLedger.UserId) ?? new Subscription { UserId = conflictLedger.UserId };
            return new QuotaAdjustmentResult(conflictSub, conflictLedger, IdempotentReplay: true);
        }

        tx.Commit();
        return new QuotaAdjustmentResult(sub, entry, IdempotentReplay: false);
    }

    public bool TryMarkWebhookProcessed(string eventId)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "INSERT INTO webhook_events (event_id, processed_at) VALUES (@event_id, NOW()) ON CONFLICT (event_id) DO NOTHING",
            conn);
        cmd.Parameters.AddWithValue("event_id", eventId);
        return cmd.ExecuteNonQuery() > 0;
    }

    private static void InsertOrUpdate(NpgsqlConnection conn, NpgsqlTransaction? tx, Subscription sub)
    {
        using var cmd = new NpgsqlCommand("""
            INSERT INTO subscriptions (id, user_id, plan_id, status, period_start, period_end, tokens_used, custom_quota_limit)
            VALUES (@id, @user_id, @plan_id, @status, @period_start, @period_end, @tokens_used, @custom_quota_limit)
            ON CONFLICT (user_id) DO UPDATE SET
                plan_id = EXCLUDED.plan_id,
                status = EXCLUDED.status,
                period_start = EXCLUDED.period_start,
                period_end = EXCLUDED.period_end,
                tokens_used = EXCLUDED.tokens_used,
                custom_quota_limit = EXCLUDED.custom_quota_limit;
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", sub.Id);
        cmd.Parameters.AddWithValue("user_id", sub.UserId);
        cmd.Parameters.AddWithValue("plan_id", sub.PlanId);
        cmd.Parameters.AddWithValue("status", sub.Status);
        cmd.Parameters.AddWithValue("period_start", sub.PeriodStart);
        cmd.Parameters.AddWithValue("period_end", sub.PeriodEnd);
        cmd.Parameters.AddWithValue("tokens_used", sub.TokensUsed);
        cmd.Parameters.AddWithValue("custom_quota_limit", (object?)sub.CustomQuotaLimit ?? DBNull.Value);
        cmd.ExecuteNonQuery();
    }
}
