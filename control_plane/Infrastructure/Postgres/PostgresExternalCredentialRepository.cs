using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresExternalCredentialRepository : IExternalCredentialRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresExternalCredentialRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public List<ExternalCredential> ListByUser(string userId)
    {
        var list = new List<ExternalCredential>();
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, user_id, provider, label, secret_enc, masked_hint,
                   region, endpoint, deployment, timeout_ms, token_limit,
                   enabled, created_at, updated_at
            FROM external_credentials
            WHERE user_id = @userId
            ORDER BY created_at DESC
            """, conn);
        cmd.Parameters.AddWithValue("userId", userId);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
            list.Add(ReadRow(reader));
        return list;
    }

    public ExternalCredential? GetById(Guid id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, user_id, provider, label, secret_enc, masked_hint,
                   region, endpoint, deployment, timeout_ms, token_limit,
                   enabled, created_at, updated_at
            FROM external_credentials
            WHERE id = @id
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadRow(reader) : null;
    }

    public ExternalCredential? FindEnabledForUser(string userId, string provider, Guid? credentialId)
    {
        using var conn = _dataSource.OpenConnection();
        var sql = credentialId.HasValue
            ? """
              SELECT id, user_id, provider, label, secret_enc, masked_hint,
                     region, endpoint, deployment, timeout_ms, token_limit,
                     enabled, created_at, updated_at
              FROM external_credentials
              WHERE id = @id AND user_id = @userId AND provider = @provider AND enabled = TRUE
              LIMIT 1
              """
            : """
              SELECT id, user_id, provider, label, secret_enc, masked_hint,
                     region, endpoint, deployment, timeout_ms, token_limit,
                     enabled, created_at, updated_at
              FROM external_credentials
              WHERE user_id = @userId AND provider = @provider AND enabled = TRUE
              ORDER BY updated_at DESC
              LIMIT 1
              """;
        using var cmd = new NpgsqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("userId", userId);
        cmd.Parameters.AddWithValue("provider", provider);
        if (credentialId.HasValue)
            cmd.Parameters.AddWithValue("id", credentialId.Value);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadRow(reader) : null;
    }

    public void Create(ExternalCredential c)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO external_credentials (
                id, user_id, provider, label, secret_enc, masked_hint,
                region, endpoint, deployment, timeout_ms, token_limit, enabled, created_at, updated_at
            )
            VALUES (
                @id, @userId, @provider, @label, @secretEnc, @maskedHint,
                @region, @endpoint, @deployment, @timeoutMs, @tokenLimit, @enabled, @createdAt, @updatedAt
            )
            """, conn);
        BindParams(cmd, c);
        cmd.ExecuteNonQuery();
    }

    public bool Update(ExternalCredential c)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            UPDATE external_credentials
            SET label = @label,
                secret_enc = @secretEnc,
                masked_hint = @maskedHint,
                region = @region,
                endpoint = @endpoint,
                deployment = @deployment,
                timeout_ms = @timeoutMs,
                token_limit = @tokenLimit,
                enabled = @enabled,
                updated_at = NOW()
            WHERE id = @id AND user_id = @userId
            """, conn);
        BindParams(cmd, c);
        return cmd.ExecuteNonQuery() > 0;
    }

    public bool Delete(Guid id, string actorUserId, bool isAdmin)
    {
        using var conn = _dataSource.OpenConnection();
        var sql = isAdmin
            ? "DELETE FROM external_credentials WHERE id = @id"
            : "DELETE FROM external_credentials WHERE id = @id AND user_id = @userId";
        using var cmd = new NpgsqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("id", id);
        if (!isAdmin)
            cmd.Parameters.AddWithValue("userId", actorUserId);
        return cmd.ExecuteNonQuery() > 0;
    }

    private static void BindParams(NpgsqlCommand cmd, ExternalCredential c)
    {
        cmd.Parameters.AddWithValue("id", c.Id);
        cmd.Parameters.AddWithValue("userId", c.UserId);
        cmd.Parameters.AddWithValue("provider", c.Provider);
        cmd.Parameters.AddWithValue("label", c.Label);
        cmd.Parameters.AddWithValue("secretEnc", c.SecretEnc);
        cmd.Parameters.AddWithValue("maskedHint", c.MaskedHint);
        cmd.Parameters.AddWithValue("region", c.Region);
        cmd.Parameters.AddWithValue("endpoint", c.Endpoint);
        cmd.Parameters.AddWithValue("deployment", c.Deployment);
        cmd.Parameters.AddWithValue("timeoutMs", c.TimeoutMs);
        cmd.Parameters.AddWithValue("tokenLimit", (object?)c.TokenLimit ?? DBNull.Value);
        cmd.Parameters.AddWithValue("enabled", c.Enabled);
        cmd.Parameters.AddWithValue("createdAt", c.CreatedAt);
        cmd.Parameters.AddWithValue("updatedAt", c.UpdatedAt);
    }

    private static ExternalCredential ReadRow(NpgsqlDataReader r) => new()
    {
        Id = r.GetGuid(0),
        UserId = r.GetString(1),
        Provider = r.GetString(2),
        Label = r.GetString(3),
        SecretEnc = r.GetString(4),
        MaskedHint = r.GetString(5),
        Region = r.GetString(6),
        Endpoint = r.GetString(7),
        Deployment = r.GetString(8),
        TimeoutMs = r.GetInt32(9),
        TokenLimit = r.IsDBNull(10) ? null : r.GetInt64(10),
        Enabled = r.GetBoolean(11),
        CreatedAt = r.GetFieldValue<DateTimeOffset>(12),
        UpdatedAt = r.GetFieldValue<DateTimeOffset>(13)
    };
}
