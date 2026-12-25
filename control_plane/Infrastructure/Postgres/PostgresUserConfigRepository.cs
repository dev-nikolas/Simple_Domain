using System.Text.Json;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Security;
using Npgsql;
using NpgsqlTypes;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresUserConfigRepository : IUserConfigRepository
{
    private readonly NpgsqlDataSource _dataSource;
    private readonly AesGcmEncryptionService? _encryption;

    public PostgresUserConfigRepository(NpgsqlDataSource dataSource, AesGcmEncryptionService? encryption = null)
    {
        _dataSource = dataSource;
        _encryption = encryption;
    }

    public UserConfig? GetByUserId(string userId)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT user_id, enable_relic_agent, system_prompt, max_tokens, allowed_paths, updated_at FROM user_configs WHERE user_id = @user_id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("user_id", userId);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return null;

        return new UserConfig
        {
            UserId = reader.GetString(0),
            EnableRelicAgent = reader.GetBoolean(1),
            SystemPrompt = _encryption is not null ? _encryption.Decrypt(reader.GetString(2)) : reader.GetString(2),
            MaxTokens = reader.GetInt32(3),
            AllowedPaths = reader.IsDBNull(4)
                ? new List<string>()
                : JsonSerializer.Deserialize<List<string>>(reader.GetString(4)) ?? new List<string>(),
            UpdatedAt = reader.GetFieldValue<DateTimeOffset>(5)
        };
    }

    public async Task<UserConfig?> GetByUserIdAsync(string userId, CancellationToken ct = default)
    {
        await using var conn = await _dataSource.OpenConnectionAsync(ct);
        await using var cmd = new NpgsqlCommand(
            "SELECT user_id, enable_relic_agent, system_prompt, max_tokens, allowed_paths, updated_at FROM user_configs WHERE user_id = @user_id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("user_id", userId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return null;

        return new UserConfig
        {
            UserId = reader.GetString(0),
            EnableRelicAgent = reader.GetBoolean(1),
            SystemPrompt = _encryption is not null ? _encryption.Decrypt(reader.GetString(2)) : reader.GetString(2),
            MaxTokens = reader.GetInt32(3),
            AllowedPaths = reader.IsDBNull(4)
                ? new List<string>()
                : JsonSerializer.Deserialize<List<string>>(reader.GetString(4)) ?? new List<string>(),
            UpdatedAt = reader.GetFieldValue<DateTimeOffset>(5)
        };
    }

    public UserConfig Upsert(UserConfig config)
    {
        config.UpdatedAt = DateTimeOffset.UtcNow;
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO user_configs (user_id, enable_relic_agent, system_prompt, max_tokens, allowed_paths, updated_at)
            VALUES (@user_id, @enable_relic_agent, @system_prompt, @max_tokens, @allowed_paths, @updated_at)
            ON CONFLICT (user_id) DO UPDATE SET
                enable_relic_agent = EXCLUDED.enable_relic_agent,
                system_prompt = EXCLUDED.system_prompt,
                max_tokens = EXCLUDED.max_tokens,
                allowed_paths = EXCLUDED.allowed_paths,
                updated_at = EXCLUDED.updated_at;
            """, conn);
        cmd.Parameters.AddWithValue("user_id", config.UserId);
        cmd.Parameters.AddWithValue("enable_relic_agent", config.EnableRelicAgent);
        var storedPrompt = _encryption is not null
            ? _encryption.Encrypt(config.SystemPrompt ?? string.Empty)
            : (config.SystemPrompt ?? string.Empty);
        cmd.Parameters.AddWithValue("system_prompt", storedPrompt);
        cmd.Parameters.AddWithValue("max_tokens", config.MaxTokens);
        cmd.Parameters.AddWithValue("allowed_paths", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(config.AllowedPaths ?? new List<string>()));
        cmd.Parameters.AddWithValue("updated_at", config.UpdatedAt);
        cmd.ExecuteNonQuery();
        return config;
    }
}
