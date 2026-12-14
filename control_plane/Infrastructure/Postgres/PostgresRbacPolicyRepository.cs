using System.Text.Json;
using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresRbacPolicyRepository : IRbacPolicyRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresRbacPolicyRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public UserRbacPolicy? GetByUserId(string userId)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT user_id, allowed_models::text, allow_read, allow_write, allow_shell, allow_network, updated_at
            FROM user_rbac_policies
            WHERE user_id = @userId
            """, conn);
        cmd.Parameters.AddWithValue("userId", userId);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return null;

        var modelsJson = reader.GetString(1);
        var models = JsonSerializer.Deserialize<List<string>>(modelsJson) ?? new List<string> { "*" };
        return new UserRbacPolicy
        {
            UserId = reader.GetString(0),
            AllowedModels = models,
            AllowRead = reader.GetBoolean(2),
            AllowWrite = reader.GetBoolean(3),
            AllowShell = reader.GetBoolean(4),
            AllowNetwork = reader.GetBoolean(5),
            UpdatedAt = reader.GetFieldValue<DateTimeOffset>(6)
        };
    }

    public void Upsert(UserRbacPolicy policy)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO user_rbac_policies (
                user_id, allowed_models, allow_read, allow_write, allow_shell, allow_network, updated_at
            )
            VALUES (@userId, @models::jsonb, @read, @write, @shell, @net, NOW())
            ON CONFLICT (user_id) DO UPDATE SET
                allowed_models = EXCLUDED.allowed_models,
                allow_read = EXCLUDED.allow_read,
                allow_write = EXCLUDED.allow_write,
                allow_shell = EXCLUDED.allow_shell,
                allow_network = EXCLUDED.allow_network,
                updated_at = NOW()
            """, conn);
        cmd.Parameters.AddWithValue("userId", policy.UserId);
        cmd.Parameters.AddWithValue("models", JsonSerializer.Serialize(policy.AllowedModels));
        cmd.Parameters.AddWithValue("read", policy.AllowRead);
        cmd.Parameters.AddWithValue("write", policy.AllowWrite);
        cmd.Parameters.AddWithValue("shell", policy.AllowShell);
        cmd.Parameters.AddWithValue("net", policy.AllowNetwork);
        cmd.ExecuteNonQuery();
    }
}
