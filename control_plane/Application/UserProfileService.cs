using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;
using Npgsql;

namespace ControlPlane.Application;

public sealed class UserProfileService
{
    private readonly IUserRepository _users;
    private readonly IPasswordHasher _hasher;
    private readonly IAuditRepository _audit;
    private readonly RedisCacheService? _redis;

    public UserProfileService(
        IUserRepository users,
        IPasswordHasher hasher,
        IAuditRepository audit,
        RedisCacheService? redis = null)
    {
        _users = users;
        _hasher = hasher;
        _audit = audit;
        _redis = redis;
    }

    public ServiceResult UpdateProfile(User caller, string? name, string? language, string? avatarUrl, string? ipAddress = null) =>
        UpdateProfileAsync(caller, name, language, avatarUrl, ipAddress).GetAwaiter().GetResult();

    public async Task<ServiceResult> UpdateProfileAsync(
        User caller, string? name, string? language, string? avatarUrl, string? ipAddress = null)
    {
        string? nextName = null;
        if (name is not null)
        {
            nextName = name.Trim();
            if (string.IsNullOrEmpty(nextName) || nextName.Length > 120)
                return new ServiceResult(400, new { error = "Name must be between 1 and 120 characters." });
        }

        string? nextLanguage = null;
        if (language is not null)
        {
            nextLanguage = language.Trim().ToLowerInvariant();
            if (nextLanguage is not ("es" or "en"))
                return new ServiceResult(400, new { error = "Language must be 'es' or 'en'." });
        }

        string? nextAvatarUrl = null;
        if (avatarUrl is not null)
        {
            nextAvatarUrl = avatarUrl.Trim();
            if (nextAvatarUrl.Length > 500)
                return new ServiceResult(400, new { error = "Avatar URL must be at most 500 characters." });
            if (nextAvatarUrl.Length > 0 && !IsAllowedAvatarUrl(nextAvatarUrl))
                return new ServiceResult(400, new { error = "Avatar URL must be empty or start with https://, http://, or /." });
        }

        var all = _users.GetAll();
        var target = all.FirstOrDefault(u => u.Id == caller.Id);
        if (target is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        if (nextName is not null) target.Name = nextName;
        if (nextLanguage is not null) target.Language = nextLanguage;
        if (nextAvatarUrl is not null) target.AvatarUrl = nextAvatarUrl;

        _users.SaveAll(all);
        if (_redis is not null)
            await _redis.ClearKeyAsync($"auth:me:{target.Id}");

        LogAudit("user.profile.update", caller.Id, target.Id, ipAddress, true, null);
        return new ServiceResult(200, new { user = AuthService.PublicUser(target) });
    }

    public async Task<ServiceResult> ExportMyDataAsync(
        User caller, NpgsqlDataSource pg, QuotaService quota, IUserConfigRepository configs)
    {
        var user = _users.GetById(caller.Id);
        if (user is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        var userConfig = configs.GetByUserId(caller.Id);
        var subscription = quota.GetSubscriptionMe(user).Body;

        await using var conn = await pg.OpenConnectionAsync();
        var usageEvents = await ReadUsageEventsAsync(conn, caller.Id);
        var chatSessions = await ReadChatSessionsAsync(conn, caller.Id);

        LogAudit("user.data.export", caller.Id, caller.Id, null, true, null);
        return new ServiceResult(200, new
        {
            exportedAt = DateTimeOffset.UtcNow,
            legalBasis = "Ley 1581 de 2012",
            profile = new
            {
                id = user.Id, email = user.Email, name = user.Name,
                role = user.Role, plan = user.Plan, activeAccount = user.ActiveAccount,
                language = user.Language, avatarUrl = user.AvatarUrl,
                emailVerified = user.EmailVerified, createdAt = user.CreatedAt, lastSeenAt = user.LastSeenAt
            },
            config = userConfig is null ? null : new
            {
                enableRelicAgent = userConfig.EnableRelicAgent,
                systemPrompt = userConfig.SystemPrompt,
                maxTokens = userConfig.MaxTokens,
                updatedAt = userConfig.UpdatedAt
            },
            subscription,
            usageEvents,
            chatSessions
        });
    }

    public async Task<ServiceResult> DeleteMyAccountAsync(
        User caller, string? password, NpgsqlDataSource pg, RedisCacheService? redis, string? ipAddress = null)
    {
        if (string.IsNullOrWhiteSpace(password))
            return new ServiceResult(400, new { error = "Password is required." });

        var user = _users.GetById(caller.Id);
        if (user is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        if (!_hasher.Verify(password, user.PasswordHash))
        {
            LogAudit("user.account.delete", caller.Id, caller.Id, ipAddress, false, "Invalid password");
            return new ServiceResult(401, new { error = "Invalid password." });
        }

        await using var conn = await pg.OpenConnectionAsync();
        await using var tx = await conn.BeginTransactionAsync();

        if (string.Equals(user.Role, "admin", StringComparison.OrdinalIgnoreCase) &&
            await CountOtherAdminsLockedAsync(conn, tx, user.Id) == 0)
        {
            await tx.RollbackAsync();
            return new ServiceResult(409, new { error = "Cannot delete the last remaining admin account." });
        }

        // Anonymize audit history, clean non-FK tables if present, then delete user (cascades FK-linked tables).
        const string deleteSql = """
            UPDATE audit_logs SET actor_id = 'deleted_user' WHERE actor_id = @id;
            DELETE FROM user_configs WHERE user_id = @id;
            DELETE FROM subscriptions WHERE user_id = @id;
            DELETE FROM usage_events WHERE user_id = @id;
            DELETE FROM users WHERE id = @id;
            """;
        await using (var cmd = new NpgsqlCommand(deleteSql, conn, tx))
        {
            cmd.Parameters.AddWithValue("id", user.Id);
            await cmd.ExecuteNonQueryAsync();
        }
        await tx.CommitAsync();

        var cache = redis ?? _redis;
        if (cache is not null)
        {
            await cache.ClearKeyAsync($"auth:me:{caller.Id}");
            await cache.ClearKeyAsync($"user:config:{caller.Id}");
        }

        LogAudit("user.account.delete", "deleted_user", null, ipAddress, true, "Self-service account deletion");
        return new ServiceResult(200, new { ok = true, deleted = true });
    }

    private static bool IsAllowedAvatarUrl(string url) =>
        url.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
        url.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
        url.StartsWith("/", StringComparison.Ordinal);

    private static async Task<int> CountOtherAdminsLockedAsync(NpgsqlConnection conn, NpgsqlTransaction tx, string userId)
    {
        await using var cmd = new NpgsqlCommand("SELECT id FROM users WHERE LOWER(role) = 'admin' FOR UPDATE", conn, tx);
        await using var reader = await cmd.ExecuteReaderAsync();
        var otherCount = 0;
        while (await reader.ReadAsync())
        {
            if (!string.Equals(reader.GetString(0), userId, StringComparison.Ordinal)) otherCount++;
        }
        return otherCount;
    }

    private static async Task<List<object>> ReadUsageEventsAsync(NpgsqlConnection conn, string userId)
    {
        var events = new List<object>();
        await using var cmd = new NpgsqlCommand(
            "SELECT id, model_id, prompt_tokens, completion_tokens, latency_ms, tok_per_sec, timestamp FROM usage_events WHERE user_id = @user_id ORDER BY timestamp DESC",
            conn);
        cmd.Parameters.AddWithValue("user_id", userId);
        await using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync())
        {
            events.Add(new
            {
                id = r.GetString(0), modelId = r.GetString(1),
                promptTokens = r.GetInt64(2), completionTokens = r.GetInt64(3),
                latencyMs = r.GetDouble(4), tokPerSec = r.GetDouble(5),
                timestamp = r.GetFieldValue<DateTimeOffset>(6)
            });
        }
        return events;
    }

    private static async Task<List<object>> ReadChatSessionsAsync(NpgsqlConnection conn, string userId)
    {
        if (!await TableExistsAsync(conn, "chat_sessions")) return new List<object>();

        var messagesBySession = new Dictionary<string, List<object>>(StringComparer.Ordinal);
        if (await TableExistsAsync(conn, "chat_messages"))
        {
            await using var msgCmd = new NpgsqlCommand(
                "SELECT m.id, m.session_id, m.role, m.content, m.tokens, m.created_at FROM chat_messages m INNER JOIN chat_sessions s ON s.id = m.session_id WHERE s.user_id = @user_id ORDER BY m.id ASC",
                conn);
            msgCmd.Parameters.AddWithValue("user_id", userId);
            await using var mr = await msgCmd.ExecuteReaderAsync();
            while (await mr.ReadAsync())
            {
                var sid = mr.GetString(1);
                if (!messagesBySession.TryGetValue(sid, out var list))
                {
                    list = new List<object>();
                    messagesBySession[sid] = list;
                }
                list.Add(new
                {
                    id = mr.GetInt64(0), role = mr.GetString(2), content = mr.GetString(3),
                    tokens = mr.GetInt32(4), createdAt = mr.GetFieldValue<DateTimeOffset>(5)
                });
            }
        }

        var sessions = new List<object>();
        await using var sessCmd = new NpgsqlCommand(
            "SELECT id, title, model_id, created_at, updated_at FROM chat_sessions WHERE user_id = @user_id ORDER BY updated_at DESC",
            conn);
        sessCmd.Parameters.AddWithValue("user_id", userId);
        await using var sr = await sessCmd.ExecuteReaderAsync();
        while (await sr.ReadAsync())
        {
            var id = sr.GetString(0);
            sessions.Add(new
            {
                id, title = sr.GetString(1), modelId = sr.IsDBNull(2) ? null : sr.GetString(2),
                createdAt = sr.GetFieldValue<DateTimeOffset>(3), updatedAt = sr.GetFieldValue<DateTimeOffset>(4),
                messages = messagesBySession.GetValueOrDefault(id) ?? new List<object>()
            });
        }
        return sessions;
    }

    private static async Task<bool> TableExistsAsync(NpgsqlConnection conn, string tableName)
    {
        await using var cmd = new NpgsqlCommand("SELECT to_regclass(@name) IS NOT NULL", conn);
        cmd.Parameters.AddWithValue("name", $"public.{tableName}");
        return await cmd.ExecuteScalarAsync() is true;
    }

    private void LogAudit(string action, string actorId, string? targetId, string? ipAddress, bool success, string? detail)
    {
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = action, ActorId = actorId, TargetId = targetId,
            IpAddress = ipAddress, Success = success, Detail = detail
        });
    }
}
