using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresGatewayKeyRepository : IGatewayKeyRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresGatewayKeyRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public List<GatewayApiKey> ListByUser(string userId)
    {
        var list = new List<GatewayApiKey>();
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, user_id, name, key_prefix, key_hash, scope, created_at, last_used_at, revoked_at
            FROM gateway_api_keys
            WHERE user_id = @userId
            ORDER BY created_at DESC
            """, conn);
        cmd.Parameters.AddWithValue("userId", userId);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
            list.Add(ReadKey(reader));
        return list;
    }

    public void Create(GatewayApiKey key)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO gateway_api_keys (id, user_id, name, key_prefix, key_hash, scope, created_at)
            VALUES (@id, @userId, @name, @keyPrefix, @keyHash, @scope, @createdAt)
            """, conn);
        cmd.Parameters.AddWithValue("id", key.Id);
        cmd.Parameters.AddWithValue("userId", key.UserId);
        cmd.Parameters.AddWithValue("name", key.Name);
        cmd.Parameters.AddWithValue("keyPrefix", key.KeyPrefix);
        cmd.Parameters.AddWithValue("keyHash", key.KeyHash);
        cmd.Parameters.AddWithValue("scope", key.Scope);
        cmd.Parameters.AddWithValue("createdAt", key.CreatedAt);
        cmd.ExecuteNonQuery();
    }

    public GatewayApiKey? GetById(Guid id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, user_id, name, key_prefix, key_hash, scope, created_at, last_used_at, revoked_at
            FROM gateway_api_keys
            WHERE id = @id
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadKey(reader) : null;
    }

    public GatewayApiKey? FindActiveByPrefix(string keyPrefix)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, user_id, name, key_prefix, key_hash, scope, created_at, last_used_at, revoked_at
            FROM gateway_api_keys
            WHERE key_prefix = @prefix AND revoked_at IS NULL
            LIMIT 1
            """, conn);
        cmd.Parameters.AddWithValue("prefix", keyPrefix);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadKey(reader) : null;
    }

    public GatewayVerifyLookup? FindActiveWithUserByPrefix(string keyPrefix)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT k.id, k.user_id, k.name, k.key_prefix, k.key_hash, k.scope, k.created_at, k.last_used_at, k.revoked_at,
                   u.role, u.token_limit, u.cloud_access, u.active_account
            FROM gateway_api_keys k
            JOIN users u ON u.id = k.user_id
            WHERE k.key_prefix = @prefix AND k.revoked_at IS NULL
            LIMIT 1
            """, conn);
        cmd.Parameters.AddWithValue("prefix", keyPrefix);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return null;

        var key = ReadKey(reader);
        var user = new GatewayKeyVerifyUser(
            UserId: key.UserId,
            Role: reader.GetString(9),
            TokenLimit: reader.IsDBNull(10) ? null : reader.GetInt64(10),
            CloudAccess: reader.GetBoolean(11),
            ActiveAccount: reader.GetBoolean(12));
        return new GatewayVerifyLookup(key, user);
    }

    public bool Revoke(Guid id, string actorUserId, bool isAdmin)
    {
        using var conn = _dataSource.OpenConnection();
        var sql = isAdmin
            ? "UPDATE gateway_api_keys SET revoked_at = NOW() WHERE id = @id AND revoked_at IS NULL"
            : "UPDATE gateway_api_keys SET revoked_at = NOW() WHERE id = @id AND user_id = @userId AND revoked_at IS NULL";
        using var cmd = new NpgsqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("id", id);
        if (!isAdmin)
            cmd.Parameters.AddWithValue("userId", actorUserId);
        return cmd.ExecuteNonQuery() > 0;
    }

    public void TouchLastUsed(Guid id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("UPDATE gateway_api_keys SET last_used_at = NOW() WHERE id = @id", conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.ExecuteNonQuery();
    }

    private static GatewayApiKey ReadKey(NpgsqlDataReader r) => new()
    {
        Id = r.GetGuid(0),
        UserId = r.GetString(1),
        Name = r.GetString(2),
        KeyPrefix = r.GetString(3),
        KeyHash = r.GetString(4),
        Scope = r.GetString(5),
        CreatedAt = r.GetFieldValue<DateTimeOffset>(6),
        LastUsedAt = r.IsDBNull(7) ? null : r.GetFieldValue<DateTimeOffset>(7),
        RevokedAt = r.IsDBNull(8) ? null : r.GetFieldValue<DateTimeOffset>(8)
    };
}
