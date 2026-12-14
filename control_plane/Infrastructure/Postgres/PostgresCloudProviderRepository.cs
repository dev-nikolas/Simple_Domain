using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresCloudProviderRepository : ICloudProviderRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresCloudProviderRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public List<CloudProviderConfig> GetAll()
    {
        var list = new List<CloudProviderConfig>();
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT provider, enabled, secret_enc, secondary_secret_enc, masked_hint,
                   region, endpoint, deployment, timeout_ms, monthly_token_limit, updated_at
            FROM cloud_provider_configs
            ORDER BY provider ASC
            """, conn);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
            list.Add(ReadRow(reader));
        return list;
    }

    public CloudProviderConfig? GetByProvider(string provider)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT provider, enabled, secret_enc, secondary_secret_enc, masked_hint,
                   region, endpoint, deployment, timeout_ms, monthly_token_limit, updated_at
            FROM cloud_provider_configs
            WHERE provider = @provider
            """, conn);
        cmd.Parameters.AddWithValue("provider", provider);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadRow(reader) : null;
    }

    public void Upsert(CloudProviderConfig c)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO cloud_provider_configs (
                provider, enabled, secret_enc, secondary_secret_enc, masked_hint,
                region, endpoint, deployment, timeout_ms, monthly_token_limit, updated_at
            )
            VALUES (
                @provider, @enabled, @secretEnc, @secondarySecretEnc, @maskedHint,
                @region, @endpoint, @deployment, @timeoutMs, @monthlyTokenLimit, NOW()
            )
            ON CONFLICT (provider) DO UPDATE SET
                enabled = EXCLUDED.enabled,
                secret_enc = EXCLUDED.secret_enc,
                secondary_secret_enc = EXCLUDED.secondary_secret_enc,
                masked_hint = EXCLUDED.masked_hint,
                region = EXCLUDED.region,
                endpoint = EXCLUDED.endpoint,
                deployment = EXCLUDED.deployment,
                timeout_ms = EXCLUDED.timeout_ms,
                monthly_token_limit = EXCLUDED.monthly_token_limit,
                updated_at = NOW()
            """, conn);
        cmd.Parameters.AddWithValue("provider", c.Provider);
        cmd.Parameters.AddWithValue("enabled", c.Enabled);
        cmd.Parameters.AddWithValue("secretEnc", c.SecretEnc);
        cmd.Parameters.AddWithValue("secondarySecretEnc", c.SecondarySecretEnc);
        cmd.Parameters.AddWithValue("maskedHint", c.MaskedHint);
        cmd.Parameters.AddWithValue("region", c.Region);
        cmd.Parameters.AddWithValue("endpoint", c.Endpoint);
        cmd.Parameters.AddWithValue("deployment", c.Deployment);
        cmd.Parameters.AddWithValue("timeoutMs", c.TimeoutMs);
        cmd.Parameters.AddWithValue("monthlyTokenLimit", (object?)c.MonthlyTokenLimit ?? DBNull.Value);
        cmd.ExecuteNonQuery();
    }

    public bool Delete(string provider)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("DELETE FROM cloud_provider_configs WHERE provider = @provider", conn);
        cmd.Parameters.AddWithValue("provider", provider);
        return cmd.ExecuteNonQuery() > 0;
    }

    private static CloudProviderConfig ReadRow(NpgsqlDataReader r) => new()
    {
        Provider = r.GetString(0),
        Enabled = r.GetBoolean(1),
        SecretEnc = r.GetString(2),
        SecondarySecretEnc = r.GetString(3),
        MaskedHint = r.GetString(4),
        Region = r.GetString(5),
        Endpoint = r.GetString(6),
        Deployment = r.GetString(7),
        TimeoutMs = r.GetInt32(8),
        MonthlyTokenLimit = r.IsDBNull(9) ? null : r.GetInt64(9),
        UpdatedAt = r.GetFieldValue<DateTimeOffset>(10)
    };
}
