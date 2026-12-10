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
        PeriodStart = reader.GetFieldValue<DateTimeOffset>(2),
        PeriodEnd = reader.GetFieldValue<DateTimeOffset>(3),
        TokensUsed = reader.GetInt64(4)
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
            "SELECT id, user_id, period_start, period_end, tokens_used FROM subscriptions WHERE user_id = @user_id LIMIT 1",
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

    public bool TryConsumeTokensAtomic(string userId, long delta, long? limit, bool isAdmin, out Subscription updated)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var sub = FindSubscriptionForUpdate(conn, tx, userId);
        var now = DateTimeOffset.UtcNow;
        sub ??= new Subscription
        {
            Id = $"sub_{Guid.NewGuid():N}"[..16],
            UserId = userId,
            PeriodStart = now,
            PeriodEnd = now.AddMonths(1)
        };

        if (!isAdmin && limit.HasValue && sub.TokensUsed + delta > limit.Value)
        {
            sub.TokensUsed = Math.Max(sub.TokensUsed, limit.Value);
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
            "SELECT id, user_id, period_start, period_end, tokens_used FROM subscriptions WHERE user_id = @user_id FOR UPDATE",
            conn, tx);
        cmd.Parameters.AddWithValue("user_id", userId);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadSub(reader) : null;
    }

    public QuotaAdjustmentResult? AdjustQuotaWithLedger(
        string targetUserId,
        long? deltaTokens,
        long? tokenLimit,
        bool clearTokenLimit,
        bool resetUsed,
        string reason,
        string actorId,
        string referenceId)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        long? currentLimit;
        using (var userCmd = new NpgsqlCommand("SELECT token_limit FROM users WHERE id = @user_id FOR UPDATE", conn, tx))
        {
            userCmd.Parameters.AddWithValue("user_id", targetUserId);
            var obj = userCmd.ExecuteScalar();
            if (obj is null || obj is DBNull)
            {
                // Distinguish "row not found" from "token_limit is NULL".
                using var existsCmd = new NpgsqlCommand("SELECT 1 FROM users WHERE id = @user_id", conn, tx);
                existsCmd.Parameters.AddWithValue("user_id", targetUserId);
                if (existsCmd.ExecuteScalar() is null)
                {
                    tx.Rollback();
                    return null;
                }
                currentLimit = null;
            }
            else
            {
                currentLimit = Convert.ToInt64(obj);
            }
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
            PeriodStart = now,
            PeriodEnd = now.AddMonths(1)
        };

        var limitBefore = currentLimit;
        var balanceBefore = limitBefore.HasValue ? Math.Max(0, limitBefore.Value - sub.TokensUsed) : 0;

        if (clearTokenLimit)
            currentLimit = null;

        if (tokenLimit.HasValue)
            currentLimit = Math.Max(0, tokenLimit.Value);

        if (deltaTokens.HasValue)
        {
            if (currentLimit.HasValue)
                currentLimit = Math.Max(0, currentLimit.Value + deltaTokens.Value);
            else if (deltaTokens.Value != 0)
                currentLimit = Math.Max(0, deltaTokens.Value);
        }

        if (resetUsed)
            sub.TokensUsed = 0;

        using (var updateLimit = new NpgsqlCommand(
            "UPDATE users SET token_limit = @token_limit WHERE id = @user_id", conn, tx))
        {
            updateLimit.Parameters.AddWithValue("user_id", targetUserId);
            updateLimit.Parameters.AddWithValue("token_limit", (object?)currentLimit ?? DBNull.Value);
            updateLimit.ExecuteNonQuery();
        }

        var balanceAfter = currentLimit.HasValue ? Math.Max(0, currentLimit.Value - sub.TokensUsed) : 0;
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

    private static void InsertOrUpdate(NpgsqlConnection conn, NpgsqlTransaction? tx, Subscription sub)
    {
        using var cmd = new NpgsqlCommand("""
            INSERT INTO subscriptions (id, user_id, period_start, period_end, tokens_used)
            VALUES (@id, @user_id, @period_start, @period_end, @tokens_used)
            ON CONFLICT (user_id) DO UPDATE SET
                period_start = EXCLUDED.period_start,
                period_end = EXCLUDED.period_end,
                tokens_used = EXCLUDED.tokens_used;
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", sub.Id);
        cmd.Parameters.AddWithValue("user_id", sub.UserId);
        cmd.Parameters.AddWithValue("period_start", sub.PeriodStart);
        cmd.Parameters.AddWithValue("period_end", sub.PeriodEnd);
        cmd.Parameters.AddWithValue("tokens_used", sub.TokensUsed);
        cmd.ExecuteNonQuery();
    }
}
