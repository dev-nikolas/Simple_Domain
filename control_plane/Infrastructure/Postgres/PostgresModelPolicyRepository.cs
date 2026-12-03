using System.Text.Json;
using ControlPlane.Domain;
using Npgsql;
using NpgsqlTypes;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresModelPolicyRepository : IModelPolicyRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresModelPolicyRepository(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    public ModelsPolicy Get()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT enabled_models, global_recommended, recommended_by_user FROM models_policy WHERE id = 1 LIMIT 1",
            conn);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return new ModelsPolicy();

        return new ModelsPolicy
        {
            EnabledModels = JsonSerializer.Deserialize<List<string>>(reader.GetString(0)) ?? new List<string>(),
            GlobalRecommended = JsonSerializer.Deserialize<List<string>>(reader.GetString(1)) ?? new List<string>(),
            RecommendedByUser = JsonSerializer.Deserialize<Dictionary<string, List<string>>>(reader.GetString(2)) ?? new Dictionary<string, List<string>>()
        };
    }

    public void Save(ModelsPolicy policy)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO models_policy (id, enabled_models, global_recommended, recommended_by_user, updated_at)
            VALUES (1, @enabled, @global_rec, @by_user, NOW())
            ON CONFLICT (id) DO UPDATE SET
                enabled_models = EXCLUDED.enabled_models,
                global_recommended = EXCLUDED.global_recommended,
                recommended_by_user = EXCLUDED.recommended_by_user,
                updated_at = NOW();
            """, conn);

        cmd.Parameters.AddWithValue("enabled", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(policy.EnabledModels ?? new List<string>()));
        cmd.Parameters.AddWithValue("global_rec", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(policy.GlobalRecommended ?? new List<string>()));
        cmd.Parameters.AddWithValue("by_user", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(policy.RecommendedByUser ?? new Dictionary<string, List<string>>()));
        cmd.ExecuteNonQuery();
    }
}
