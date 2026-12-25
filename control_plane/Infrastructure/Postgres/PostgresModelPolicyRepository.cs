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

    public async Task<ModelsPolicy> GetAsync(CancellationToken ct = default)
    {
        await using var conn = await _dataSource.OpenConnectionAsync(ct);
        await using var cmd = new NpgsqlCommand(
            "SELECT enabled_models, global_recommended, recommended_by_user FROM models_policy WHERE id = 1 LIMIT 1",
            conn);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return new ModelsPolicy();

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

    public ModelsPolicy TogglePolicyAtomic(string modelId, string scope, bool enabled, string? targetUserId = null)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        using (var ensureCmd = new NpgsqlCommand("""
            INSERT INTO models_policy (id, enabled_models, global_recommended, recommended_by_user, updated_at)
            VALUES (1, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, NOW())
            ON CONFLICT (id) DO NOTHING;
            """, conn, tx))
        {
            ensureCmd.ExecuteNonQuery();
        }

        ModelsPolicy policy;
        using (var selectCmd = new NpgsqlCommand(
            "SELECT enabled_models, global_recommended, recommended_by_user FROM models_policy WHERE id = 1 FOR UPDATE",
            conn, tx))
        {
            using var reader = selectCmd.ExecuteReader();
            if (!reader.Read())
                throw new InvalidOperationException("Failed to lock models_policy row.");

            policy = new ModelsPolicy
            {
                EnabledModels = JsonSerializer.Deserialize<List<string>>(reader.GetString(0)) ?? new List<string>(),
                GlobalRecommended = JsonSerializer.Deserialize<List<string>>(reader.GetString(1)) ?? new List<string>(),
                RecommendedByUser = JsonSerializer.Deserialize<Dictionary<string, List<string>>>(reader.GetString(2)) ?? new Dictionary<string, List<string>>()
            };
        }

        var normalizedScope = scope.Trim().ToLowerInvariant();
        if (normalizedScope == "enabled")
        {
            if (enabled)
            {
                if (!policy.EnabledModels.Contains(modelId, StringComparer.Ordinal))
                    policy.EnabledModels.Add(modelId);
            }
            else
            {
                policy.EnabledModels.RemoveAll(m => string.Equals(m, modelId, StringComparison.Ordinal));
                policy.GlobalRecommended.RemoveAll(m => string.Equals(m, modelId, StringComparison.Ordinal));
                foreach (var list in policy.RecommendedByUser.Values)
                {
                    list.RemoveAll(m => string.Equals(m, modelId, StringComparison.Ordinal));
                }
            }
        }
        else if (normalizedScope == "recommended")
        {
            if (enabled && !policy.EnabledModels.Contains(modelId, StringComparer.Ordinal))
                throw new InvalidOperationException("Model must be enabled before recommending.");

            if (string.IsNullOrWhiteSpace(targetUserId))
            {
                if (enabled)
                {
                    if (!policy.GlobalRecommended.Contains(modelId, StringComparer.Ordinal))
                        policy.GlobalRecommended.Add(modelId);
                }
                else
                {
                    policy.GlobalRecommended.RemoveAll(m => string.Equals(m, modelId, StringComparison.Ordinal));
                }
            }
            else
            {
                var uid = targetUserId.Trim();
                if (!policy.RecommendedByUser.TryGetValue(uid, out var userList))
                {
                    userList = new List<string>();
                    if (enabled) policy.RecommendedByUser[uid] = userList;
                }

                if (enabled)
                {
                    if (!userList.Contains(modelId, StringComparer.Ordinal))
                        userList.Add(modelId);
                }
                else
                {
                    userList.RemoveAll(m => string.Equals(m, modelId, StringComparison.Ordinal));
                }
            }
        }
        else
        {
            throw new ArgumentException("Scope must be 'enabled' or 'recommended'.", nameof(scope));
        }

        using (var updateCmd = new NpgsqlCommand("""
            UPDATE models_policy
            SET enabled_models = @enabled,
                global_recommended = @global_rec,
                recommended_by_user = @by_user,
                updated_at = NOW()
            WHERE id = 1;
            """, conn, tx))
        {
            updateCmd.Parameters.AddWithValue("enabled", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(policy.EnabledModels));
            updateCmd.Parameters.AddWithValue("global_rec", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(policy.GlobalRecommended));
            updateCmd.Parameters.AddWithValue("by_user", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(policy.RecommendedByUser));
            updateCmd.ExecuteNonQuery();
        }

        tx.Commit();
        return policy;
    }
}
