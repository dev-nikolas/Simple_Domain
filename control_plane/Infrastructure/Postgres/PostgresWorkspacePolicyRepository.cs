using System.Text.Json;
using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresWorkspacePolicyRepository : IWorkspacePolicyRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresWorkspacePolicyRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public WorkspacePolicy Get()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT allowed_roots::text, blocked_patterns::text, require_worktree_for_code, updated_at
            FROM workspace_policies
            WHERE id = 1
            """, conn);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read())
            return new WorkspacePolicy();

        var roots = JsonSerializer.Deserialize<List<string>>(reader.GetString(0)) ?? new List<string>();
        var blocked = JsonSerializer.Deserialize<List<string>>(reader.GetString(1)) ?? new WorkspacePolicy().BlockedPatterns;
        return new WorkspacePolicy
        {
            AllowedRoots = roots,
            BlockedPatterns = blocked,
            RequireWorktreeForCode = reader.GetBoolean(2),
            UpdatedAt = reader.GetFieldValue<DateTimeOffset>(3)
        };
    }

    public void Save(WorkspacePolicy policy)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO workspace_policies (id, allowed_roots, blocked_patterns, require_worktree_for_code, updated_at)
            VALUES (1, @roots::jsonb, @blocked::jsonb, @worktree, NOW())
            ON CONFLICT (id) DO UPDATE SET
                allowed_roots = EXCLUDED.allowed_roots,
                blocked_patterns = EXCLUDED.blocked_patterns,
                require_worktree_for_code = EXCLUDED.require_worktree_for_code,
                updated_at = NOW()
            """, conn);
        cmd.Parameters.AddWithValue("roots", JsonSerializer.Serialize(policy.AllowedRoots));
        cmd.Parameters.AddWithValue("blocked", JsonSerializer.Serialize(policy.BlockedPatterns));
        cmd.Parameters.AddWithValue("worktree", policy.RequireWorktreeForCode);
        cmd.ExecuteNonQuery();
    }
}
