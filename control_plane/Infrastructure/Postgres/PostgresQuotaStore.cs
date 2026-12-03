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

        using var sel = new NpgsqlCommand(
            "SELECT id, user_id, plan_id, status, period_start, period_end, tokens_used, custom_quota_limit FROM subscriptions WHERE user_id = @user_id FOR UPDATE",
            conn, tx);
        sel.Parameters.AddWithValue("user_id", user.Id);

        Subscription? sub;
        using (var reader = sel.ExecuteReader())
        {
            sub = reader.Read() ? ReadSub(reader) : null;
        }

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

        using var sel = new NpgsqlCommand(
            "SELECT id, user_id, plan_id, status, period_start, period_end, tokens_used, custom_quota_limit FROM subscriptions WHERE user_id = @user_id FOR UPDATE",
            conn, tx);
        sel.Parameters.AddWithValue("user_id", userId);

        Subscription? sub;
        using (var reader = sel.ExecuteReader())
        {
            sub = reader.Read() ? ReadSub(reader) : null;
        }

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
