using System.Text.Json;
using ControlPlane.Domain;
using Npgsql;
using NpgsqlTypes;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresCloudPolicyRepository : ICloudPolicyRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresCloudPolicyRepository(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    private static CloudPolicy DefaultPolicy() => new(
        true,
        new List<string>());

    public CloudPolicy Get()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT allow_docker_compose, allowed_remote_hosts FROM cloud_policies WHERE id = 1 LIMIT 1",
            conn);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return DefaultPolicy();

        return new CloudPolicy(
            reader.GetBoolean(0),
            JsonSerializer.Deserialize<List<string>>(reader.GetString(1)) ?? new List<string>());
    }

    public void Save(CloudPolicy policy)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO cloud_policies (id, allow_docker_compose, allowed_remote_hosts, updated_at)
            VALUES (1, @allow_docker_compose, @hosts, NOW())
            ON CONFLICT (id) DO UPDATE SET
                allow_docker_compose = EXCLUDED.allow_docker_compose,
                allowed_remote_hosts = EXCLUDED.allowed_remote_hosts,
                updated_at = NOW();
            """, conn);
        cmd.Parameters.AddWithValue("allow_docker_compose", policy.AllowDockerCompose);
        cmd.Parameters.AddWithValue("hosts", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(policy.AllowedRemoteHosts ?? new List<string>()));
        cmd.ExecuteNonQuery();
    }
}
