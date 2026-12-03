using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresServerNodeRepository : IServerNodeRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresServerNodeRepository(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    private static ServerNode ReadNode(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetString(0),
        Name = reader.GetString(1),
        Role = reader.GetString(2),
        BaseUrl = reader.GetString(3),
        Region = reader.GetString(4),
        MaxConcurrency = reader.GetInt32(5),
        TokenHash = reader.GetString(6),
        Status = reader.GetString(7),
        LastSeenAt = reader.IsDBNull(8) ? null : reader.GetFieldValue<DateTimeOffset>(8),
        CreatedAt = reader.GetFieldValue<DateTimeOffset>(9)
    };

    public List<ServerNode> GetAll()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, name, role, base_url, region, max_concurrency, token_hash, status, last_seen_at, created_at FROM server_nodes ORDER BY created_at ASC",
            conn);
        using var reader = cmd.ExecuteReader();
        var list = new List<ServerNode>();
        while (reader.Read())
        {
            list.Add(ReadNode(reader));
        }
        return list;
    }

    public ServerNode? GetById(string id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, name, role, base_url, region, max_concurrency, token_hash, status, last_seen_at, created_at FROM server_nodes WHERE id = @id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadNode(reader) : null;
    }

    public ServerNode? GetByTokenHash(string tokenHash)
    {
        if (string.IsNullOrWhiteSpace(tokenHash)) return null;
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, name, role, base_url, region, max_concurrency, token_hash, status, last_seen_at, created_at FROM server_nodes WHERE token_hash = @token_hash LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("token_hash", tokenHash);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadNode(reader) : null;
    }

    public void Upsert(ServerNode node)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO server_nodes (id, name, role, base_url, region, max_concurrency, token_hash, status, last_seen_at, created_at)
            VALUES (@id, @name, @role, @base_url, @region, @max_concurrency, @token_hash, @status, @last_seen_at, @created_at)
            ON CONFLICT (id) DO UPDATE SET
                name = EXCLUDED.name,
                role = EXCLUDED.role,
                base_url = EXCLUDED.base_url,
                region = EXCLUDED.region,
                max_concurrency = EXCLUDED.max_concurrency,
                token_hash = EXCLUDED.token_hash,
                status = EXCLUDED.status,
                last_seen_at = EXCLUDED.last_seen_at;
            """, conn);
        cmd.Parameters.AddWithValue("id", node.Id);
        cmd.Parameters.AddWithValue("name", node.Name);
        cmd.Parameters.AddWithValue("role", node.Role);
        cmd.Parameters.AddWithValue("base_url", node.BaseUrl);
        cmd.Parameters.AddWithValue("region", node.Region);
        cmd.Parameters.AddWithValue("max_concurrency", node.MaxConcurrency);
        cmd.Parameters.AddWithValue("token_hash", node.TokenHash);
        cmd.Parameters.AddWithValue("status", node.Status);
        cmd.Parameters.AddWithValue("last_seen_at", (object?)node.LastSeenAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("created_at", node.CreatedAt);
        cmd.ExecuteNonQuery();
    }

    public bool Delete(string id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("DELETE FROM server_nodes WHERE id = @id", conn);
        cmd.Parameters.AddWithValue("id", id);
        return cmd.ExecuteNonQuery() > 0;
    }

    public void UpdateLastSeen(string id, string status, DateTimeOffset lastSeenAt)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "UPDATE server_nodes SET status = @status, last_seen_at = @last_seen_at WHERE id = @id",
            conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("status", status);
        cmd.Parameters.AddWithValue("last_seen_at", lastSeenAt);
        cmd.ExecuteNonQuery();
    }
}
