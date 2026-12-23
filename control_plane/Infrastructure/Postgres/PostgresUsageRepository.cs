using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed record UserUsageAggregate(
    string UserId,
    int TotalRequests,
    long PromptTokens,
    long CompletionTokens,
    double AvgLatencyMs,
    double AvgTokPerSec);

public sealed record UsageGroupAggregate(
    string Key,
    int TotalRequests,
    long PromptTokens,
    long CompletionTokens);

public sealed record ModelUsageAggregate(
    string ModelId,
    int Requests,
    long PromptTokens,
    long CompletionTokens,
    double AvgLatencyMs,
    double AvgTokPerSec);

public sealed class PostgresUsageRepository : IUsageRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresUsageRepository(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    public List<UsageEvent> GetAll()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, model_id, prompt_tokens, completion_tokens, latency_ms, tok_per_sec, origin, provider, timestamp FROM usage_events ORDER BY timestamp ASC",
            conn);
        using var reader = cmd.ExecuteReader();
        var list = new List<UsageEvent>();
        while (reader.Read())
        {
            list.Add(new UsageEvent
            {
                Id = reader.GetString(0),
                UserId = reader.GetString(1),
                ModelId = reader.GetString(2),
                PromptTokens = reader.GetInt64(3),
                CompletionTokens = reader.GetInt64(4),
                LatencyMs = reader.GetDouble(5),
                TokPerSec = reader.GetDouble(6),
                Origin = reader.IsDBNull(7) ? "local" : reader.GetString(7),
                Provider = reader.IsDBNull(8) ? "relic_local" : reader.GetString(8),
                Timestamp = reader.GetFieldValue<DateTimeOffset>(9)
            });
        }
        return list;
    }

    public void Append(UsageEvent usageEvent)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO usage_events (id, user_id, model_id, prompt_tokens, completion_tokens, latency_ms, tok_per_sec, origin, provider, timestamp)
            VALUES (@id, @user_id, @model_id, @prompt_tokens, @completion_tokens, @latency_ms, @tok_per_sec, @origin, @provider, @timestamp)
            ON CONFLICT (id) DO NOTHING;
            """, conn);
        cmd.Parameters.AddWithValue("id", usageEvent.Id);
        cmd.Parameters.AddWithValue("user_id", usageEvent.UserId);
        cmd.Parameters.AddWithValue("model_id", usageEvent.ModelId);
        cmd.Parameters.AddWithValue("prompt_tokens", usageEvent.PromptTokens);
        cmd.Parameters.AddWithValue("completion_tokens", usageEvent.CompletionTokens);
        cmd.Parameters.AddWithValue("latency_ms", usageEvent.LatencyMs);
        cmd.Parameters.AddWithValue("tok_per_sec", usageEvent.TokPerSec);
        cmd.Parameters.AddWithValue("origin", string.IsNullOrWhiteSpace(usageEvent.Origin) ? "local" : usageEvent.Origin);
        cmd.Parameters.AddWithValue("provider", string.IsNullOrWhiteSpace(usageEvent.Provider) ? "relic_local" : usageEvent.Provider);
        cmd.Parameters.AddWithValue("timestamp", usageEvent.Timestamp);
        cmd.ExecuteNonQuery();
    }

    public Dictionary<string, UserUsageAggregate> GetUserAggregates()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT user_id,
                   COUNT(*)::int AS total_requests,
                   COALESCE(SUM(prompt_tokens), 0)::bigint AS prompt_tokens,
                   COALESCE(SUM(completion_tokens), 0)::bigint AS completion_tokens,
                   COALESCE(AVG(latency_ms), 0)::double precision AS avg_latency_ms,
                   COALESCE(AVG(tok_per_sec), 0)::double precision AS avg_tok_per_sec
            FROM usage_events
            GROUP BY user_id;
            """, conn);
        using var reader = cmd.ExecuteReader();
        var map = new Dictionary<string, UserUsageAggregate>(StringComparer.Ordinal);
        while (reader.Read())
        {
            var agg = new UserUsageAggregate(
                reader.GetString(0),
                reader.GetInt32(1),
                reader.GetInt64(2),
                reader.GetInt64(3),
                Math.Round(reader.GetDouble(4), 2),
                Math.Round(reader.GetDouble(5), 2));
            map[agg.UserId] = agg;
        }
        return map;
    }

    public (int TotalRequests, long PromptTokens, long CompletionTokens, double AvgLatencyMs, double AvgTokPerSec) GetGlobalAggregate()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT COUNT(*)::int,
                   COALESCE(SUM(prompt_tokens), 0)::bigint,
                   COALESCE(SUM(completion_tokens), 0)::bigint,
                   COALESCE(AVG(latency_ms), 0)::double precision,
                   COALESCE(AVG(tok_per_sec), 0)::double precision
            FROM usage_events;
            """, conn);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return (0, 0, 0, 0, 0);
        return (
            reader.GetInt32(0),
            reader.GetInt64(1),
            reader.GetInt64(2),
            Math.Round(reader.GetDouble(3), 2),
            Math.Round(reader.GetDouble(4), 2)
        );
    }

    public (int TotalRequests, long PromptTokens, long CompletionTokens, double AvgLatencyMs, double AvgTokPerSec) GetUserAggregate(string userId)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT COUNT(*)::int,
                   COALESCE(SUM(prompt_tokens), 0)::bigint,
                   COALESCE(SUM(completion_tokens), 0)::bigint,
                   COALESCE(AVG(latency_ms), 0)::double precision,
                   COALESCE(AVG(tok_per_sec), 0)::double precision
            FROM usage_events
            WHERE user_id = @uid;
            """, conn);
        cmd.Parameters.AddWithValue("uid", userId);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return (0, 0, 0, 0, 0);
        return (
            reader.GetInt32(0),
            reader.GetInt64(1),
            reader.GetInt64(2),
            Math.Round(reader.GetDouble(3), 2),
            Math.Round(reader.GetDouble(4), 2)
        );
    }

    public List<UsageGroupAggregate> GetOriginAggregates(string? userId = null) =>
        GetColumnAggregates("origin", "local", userId);

    public List<UsageGroupAggregate> GetProviderAggregates(string? userId = null) =>
        GetColumnAggregates("provider", "relic_local", userId);

    private List<UsageGroupAggregate> GetColumnAggregates(string column, string fallback, string? userId)
    {
        var sql = column switch
        {
            "origin" => userId is null
                ? """
                    SELECT LOWER(COALESCE(NULLIF(BTRIM(origin), ''), @fallback)) AS grp_key,
                           COUNT(*)::int,
                           COALESCE(SUM(prompt_tokens), 0)::bigint,
                           COALESCE(SUM(completion_tokens), 0)::bigint
                    FROM usage_events
                    GROUP BY grp_key
                    ORDER BY grp_key;
                    """
                : """
                    SELECT LOWER(COALESCE(NULLIF(BTRIM(origin), ''), @fallback)) AS grp_key,
                           COUNT(*)::int,
                           COALESCE(SUM(prompt_tokens), 0)::bigint,
                           COALESCE(SUM(completion_tokens), 0)::bigint
                    FROM usage_events
                    WHERE user_id = @uid
                    GROUP BY grp_key
                    ORDER BY grp_key;
                    """,
            "provider" => userId is null
                ? """
                    SELECT LOWER(COALESCE(NULLIF(BTRIM(provider), ''), @fallback)) AS grp_key,
                           COUNT(*)::int,
                           COALESCE(SUM(prompt_tokens), 0)::bigint,
                           COALESCE(SUM(completion_tokens), 0)::bigint
                    FROM usage_events
                    GROUP BY grp_key
                    ORDER BY grp_key;
                    """
                : """
                    SELECT LOWER(COALESCE(NULLIF(BTRIM(provider), ''), @fallback)) AS grp_key,
                           COUNT(*)::int,
                           COALESCE(SUM(prompt_tokens), 0)::bigint,
                           COALESCE(SUM(completion_tokens), 0)::bigint
                    FROM usage_events
                    WHERE user_id = @uid
                    GROUP BY grp_key
                    ORDER BY grp_key;
                    """,
            _ => throw new ArgumentOutOfRangeException(nameof(column))
        };

        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("fallback", fallback);
        if (userId is not null)
        {
            cmd.Parameters.AddWithValue("uid", userId);
        }
        using var reader = cmd.ExecuteReader();
        var list = new List<UsageGroupAggregate>();
        while (reader.Read())
        {
            list.Add(new UsageGroupAggregate(
                reader.GetString(0),
                reader.GetInt32(1),
                reader.GetInt64(2),
                reader.GetInt64(3)));
        }
        return list;
    }

    public List<ModelUsageAggregate> GetModelAggregatesForUser(string userId)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT COALESCE(NULLIF(BTRIM(model_id), ''), 'default') AS model_key,
                   COUNT(*)::int,
                   COALESCE(SUM(prompt_tokens), 0)::bigint,
                   COALESCE(SUM(completion_tokens), 0)::bigint,
                   COALESCE(AVG(latency_ms), 0)::double precision,
                   COALESCE(AVG(tok_per_sec), 0)::double precision
            FROM usage_events
            WHERE user_id = @uid
            GROUP BY model_key
            ORDER BY (COALESCE(SUM(prompt_tokens), 0) + COALESCE(SUM(completion_tokens), 0)) DESC;
            """, conn);
        cmd.Parameters.AddWithValue("uid", userId);
        using var reader = cmd.ExecuteReader();
        var list = new List<ModelUsageAggregate>();
        while (reader.Read())
        {
            list.Add(new ModelUsageAggregate(
                reader.GetString(0),
                reader.GetInt32(1),
                reader.GetInt64(2),
                reader.GetInt64(3),
                Math.Round(reader.GetDouble(4), 2),
                Math.Round(reader.GetDouble(5), 2)));
        }
        return list;
    }
}
