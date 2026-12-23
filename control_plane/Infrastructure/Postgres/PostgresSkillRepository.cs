using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using ControlPlane.Application;
using ControlPlane.Domain;
using Npgsql;
using NpgsqlTypes;

namespace ControlPlane.Infrastructure.Postgres;

public sealed partial class PostgresSkillRepository
{
    private const int MaxInstructionsLength = 4000;
    private readonly NpgsqlDataSource _dataSource;

    public PostgresSkillRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public List<EffectiveSkillRecord> GetEffectiveSkillsForUser(string userId)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT s.id, s.owner_user_id, s.slug, s.name, s.description, s.instructions_md,
                   s.allowed_models, s.is_default, s.enabled, s.created_at, s.updated_at,
                   o.enabled AS override_enabled, o.allowed_models AS override_allowed_models
            FROM skills s
            LEFT JOIN user_skill_overrides o ON o.skill_id = s.id AND o.user_id = @userId
            WHERE s.owner_user_id IS NULL OR s.owner_user_id = @userId
            ORDER BY s.is_default DESC, s.slug ASC;
            """, conn);
        cmd.Parameters.AddWithValue("userId", userId);

        using var reader = cmd.ExecuteReader();
        var list = new List<EffectiveSkillRecord>();
        while (reader.Read()) list.Add(ReadEffectiveSkill(reader, userId));
        return list;
    }

    public EffectiveSkillRecord CreateUserSkill(
        string userId, string? slug, string name, string? description,
        string? instructionsMd, List<string>? allowedModels, bool enabled)
    {
        var id = $"skill_{Guid.NewGuid():N}"[..22];
        var cleanSlug = SanitizeSlug(slug, name);
        var cleanName = name.Trim();
        var cleanDesc = (description ?? string.Empty).Trim();
        var cappedMd = CapInstructions(instructionsMd);
        var models = NormalizeModels(allowedModels);

        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO skills (id, owner_user_id, slug, name, description, instructions_md, allowed_models, is_default, enabled, created_at, updated_at)
            VALUES (@id, @ownerUserId, @slug, @name, @description, @instructionsMd, @allowedModels, FALSE, @enabled, NOW(), NOW())
            RETURNING created_at, updated_at;
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("ownerUserId", userId);
        cmd.Parameters.AddWithValue("slug", cleanSlug);
        cmd.Parameters.AddWithValue("name", cleanName);
        cmd.Parameters.AddWithValue("description", cleanDesc);
        cmd.Parameters.AddWithValue("instructionsMd", cappedMd);
        cmd.Parameters.AddWithValue("allowedModels", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(models));
        cmd.Parameters.AddWithValue("enabled", enabled);

        using var reader = cmd.ExecuteReader();
        reader.Read();
        return new EffectiveSkillRecord
        {
            Id = id, OwnerUserId = userId, Slug = cleanSlug, Name = cleanName,
            Description = cleanDesc, InstructionsMd = cappedMd, AllowedModels = models,
            IsDefault = false, Enabled = enabled, IsOwned = true,
            CreatedAt = reader.GetFieldValue<DateTimeOffset>(0),
            UpdatedAt = reader.GetFieldValue<DateTimeOffset>(1)
        };
    }

    public (int StatusCode, EffectiveSkillRecord? Skill, string? Error) UpdateSkillOrOverride(
        User caller, string skillId, bool? enabled, List<string>? allowedModels,
        string? name, string? description, string? instructionsMd, bool globalAdminEdit = false)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();
        var existing = FindSkillById(conn, tx, skillId);
        if (existing is null) return (404, null, "Skill not found.");

        if (existing.OwnerUserId is null)
        {
            if (globalAdminEdit && AdminService.IsAdmin(caller))
                UpdateSkillRow(conn, tx, existing, enabled, allowedModels, name, description, instructionsMd);
            else
                UpsertUserOverride(conn, tx, caller.Id, existing, enabled, allowedModels);
            var updatedDefault = GetEffectiveSkillById(conn, tx, caller.Id, skillId);
            tx.Commit();
            return (200, updatedDefault, null);
        }

        if (string.Equals(existing.OwnerUserId, caller.Id, StringComparison.Ordinal))
        {
            UpdateSkillRow(conn, tx, existing, enabled, allowedModels, name, description, instructionsMd);
            var updatedOwned = GetEffectiveSkillById(conn, tx, caller.Id, skillId);
            tx.Commit();
            return (200, updatedOwned, null);
        }

        return (403, null, "Forbidden.");
    }

    public (int StatusCode, string? Error) DeleteUserSkill(User caller, string skillId)
    {
        using var conn = _dataSource.OpenConnection();
        var existing = FindSkillById(conn, null, skillId);
        if (existing is null) return (404, "Skill not found.");
        if (existing.IsDefault || existing.OwnerUserId is null) return (403, "Default skills cannot be deleted.");
        if (!string.Equals(existing.OwnerUserId, caller.Id, StringComparison.Ordinal) && !AdminService.IsAdmin(caller))
            return (403, "Forbidden.");

        using var cmd = new NpgsqlCommand("DELETE FROM skills WHERE id = @id;", conn);
        cmd.Parameters.AddWithValue("id", skillId);
        cmd.ExecuteNonQuery();
        return (200, null);
    }

    public int SeedDefaultSkills(IEnumerable<SkillSeedItem> items)
    {
        using var conn = _dataSource.OpenConnection();
        var count = 0;
        foreach (var item in items)
        {
            var slug = SanitizeSlug(item.Slug, item.Name);
            var rawId = $"skill_def_{slug}";
            var id = rawId.Length <= 64
                ? rawId
                : $"skill_def_{slug[..45]}_{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(slug)))[..8].ToLowerInvariant()}";
            using var cmd = new NpgsqlCommand("""
                INSERT INTO skills (id, owner_user_id, slug, name, description, instructions_md, allowed_models, is_default, enabled, created_at, updated_at)
                VALUES (@id, NULL, @slug, @name, @description, @instructionsMd, @allowedModels, TRUE, @enabled, NOW(), NOW())
                ON CONFLICT (slug) WHERE owner_user_id IS NULL DO UPDATE SET
                    name = EXCLUDED.name, description = EXCLUDED.description,
                    instructions_md = EXCLUDED.instructions_md, updated_at = NOW();
                """, conn);
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("slug", slug);
            cmd.Parameters.AddWithValue("name", item.Name.Trim());
            cmd.Parameters.AddWithValue("description", (item.Description ?? string.Empty).Trim());
            cmd.Parameters.AddWithValue("instructionsMd", CapInstructions(item.InstructionsMd));
            cmd.Parameters.AddWithValue("allowedModels", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(NormalizeModels(item.AllowedModels)));
            cmd.Parameters.AddWithValue("enabled", item.Enabled);
            cmd.ExecuteNonQuery();
            count++;
        }
        return count;
    }

    public List<ConnectorStateRecord> GetConnectorsState()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("SELECT connector_id, enabled, updated_by, updated_at FROM connectors_state ORDER BY connector_id ASC;", conn);
        using var reader = cmd.ExecuteReader();
        var list = new List<ConnectorStateRecord>();
        while (reader.Read())
            list.Add(new ConnectorStateRecord(reader.GetString(0), reader.GetBoolean(1), reader.IsDBNull(2) ? null : reader.GetString(2), reader.GetFieldValue<DateTimeOffset>(3)));
        return list;
    }

    public ConnectorStateRecord SetConnectorState(string connectorId, bool enabled, string updatedBy)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO connectors_state (connector_id, enabled, updated_by, updated_at)
            VALUES (@connectorId, @enabled, @updatedBy, NOW())
            ON CONFLICT (connector_id) DO UPDATE SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = NOW()
            RETURNING connector_id, enabled, updated_by, updated_at;
            """, conn);
        cmd.Parameters.AddWithValue("connectorId", connectorId.Trim());
        cmd.Parameters.AddWithValue("enabled", enabled);
        cmd.Parameters.AddWithValue("updatedBy", updatedBy);
        using var reader = cmd.ExecuteReader();
        reader.Read();
        return new ConnectorStateRecord(reader.GetString(0), reader.GetBoolean(1), reader.IsDBNull(2) ? null : reader.GetString(2), reader.GetFieldValue<DateTimeOffset>(3));
    }

    private static void UpdateSkillRow(
        NpgsqlConnection conn, NpgsqlTransaction? tx, SkillRecord existing,
        bool? enabled, List<string>? allowedModels, string? name, string? description, string? instructionsMd)
    {
        using var cmd = new NpgsqlCommand("""
            UPDATE skills SET name = @name, description = @description, instructions_md = @instructionsMd,
                allowed_models = @allowedModels, enabled = @enabled, updated_at = NOW() WHERE id = @id;
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", existing.Id);
        cmd.Parameters.AddWithValue("name", string.IsNullOrWhiteSpace(name) ? existing.Name : name.Trim());
        cmd.Parameters.AddWithValue("description", description is null ? existing.Description : description.Trim());
        cmd.Parameters.AddWithValue("instructionsMd", instructionsMd is null ? existing.InstructionsMd : CapInstructions(instructionsMd));
        cmd.Parameters.AddWithValue("allowedModels", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(allowedModels is null ? existing.AllowedModels : NormalizeModels(allowedModels)));
        cmd.Parameters.AddWithValue("enabled", enabled ?? existing.Enabled);
        cmd.ExecuteNonQuery();
    }

    private static void UpsertUserOverride(NpgsqlConnection conn, NpgsqlTransaction? tx, string userId, SkillRecord existing, bool? enabled, List<string>? allowedModels)
    {
        using var cmd = new NpgsqlCommand("""
            INSERT INTO user_skill_overrides (user_id, skill_id, enabled, allowed_models, updated_at)
            VALUES (@userId, @skillId, @insertEnabled, @allowedModels, NOW())
            ON CONFLICT (user_id, skill_id) DO UPDATE SET
                enabled = COALESCE(@updateEnabled, user_skill_overrides.enabled),
                allowed_models = CASE WHEN @hasModels THEN @allowedModels ELSE user_skill_overrides.allowed_models END,
                updated_at = NOW();
            """, conn, tx);
        cmd.Parameters.AddWithValue("userId", userId);
        cmd.Parameters.AddWithValue("skillId", existing.Id);
        cmd.Parameters.AddWithValue("insertEnabled", enabled ?? existing.Enabled);
        cmd.Parameters.AddWithValue("updateEnabled", enabled.HasValue ? enabled.Value : DBNull.Value);
        cmd.Parameters.AddWithValue("hasModels", allowedModels is not null);
        cmd.Parameters.AddWithValue("allowedModels", NpgsqlDbType.Jsonb, allowedModels is null ? DBNull.Value : JsonSerializer.Serialize(NormalizeModels(allowedModels)));
        cmd.ExecuteNonQuery();
    }

    private static SkillRecord? FindSkillById(NpgsqlConnection conn, NpgsqlTransaction? tx, string skillId)
    {
        using var cmd = new NpgsqlCommand("SELECT id, owner_user_id, slug, name, description, instructions_md, allowed_models, is_default, enabled, created_at, updated_at FROM skills WHERE id = @id LIMIT 1;", conn, tx);
        cmd.Parameters.AddWithValue("id", skillId);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return null;
        return new SkillRecord
        {
            Id = reader.GetString(0), OwnerUserId = reader.IsDBNull(1) ? null : reader.GetString(1),
            Slug = reader.GetString(2), Name = reader.GetString(3), Description = reader.GetString(4),
            InstructionsMd = reader.GetString(5),
            AllowedModels = JsonSerializer.Deserialize<List<string>>(reader.GetString(6)) ?? new List<string> { "*" },
            IsDefault = reader.GetBoolean(7), Enabled = reader.GetBoolean(8),
            CreatedAt = reader.GetFieldValue<DateTimeOffset>(9), UpdatedAt = reader.GetFieldValue<DateTimeOffset>(10)
        };
    }

    private static EffectiveSkillRecord? GetEffectiveSkillById(NpgsqlConnection conn, NpgsqlTransaction? tx, string userId, string skillId)
    {
        using var cmd = new NpgsqlCommand("""
            SELECT s.id, s.owner_user_id, s.slug, s.name, s.description, s.instructions_md,
                   s.allowed_models, s.is_default, s.enabled, s.created_at, s.updated_at,
                   o.enabled AS override_enabled, o.allowed_models AS override_allowed_models
            FROM skills s LEFT JOIN user_skill_overrides o ON o.skill_id = s.id AND o.user_id = @userId
            WHERE s.id = @skillId LIMIT 1;
            """, conn, tx);
        cmd.Parameters.AddWithValue("userId", userId);
        cmd.Parameters.AddWithValue("skillId", skillId);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadEffectiveSkill(reader, userId) : null;
    }

    private static EffectiveSkillRecord ReadEffectiveSkill(NpgsqlDataReader r, string userId)
    {
        var ownerId = r.IsDBNull(1) ? null : r.GetString(1);
        var baseModels = JsonSerializer.Deserialize<List<string>>(r.GetString(6)) ?? new List<string> { "*" };
        var overrideModels = r.IsDBNull(12) ? null : JsonSerializer.Deserialize<List<string>>(r.GetString(12));
        return new EffectiveSkillRecord
        {
            Id = r.GetString(0), OwnerUserId = ownerId, Slug = r.GetString(2), Name = r.GetString(3),
            Description = r.GetString(4), InstructionsMd = r.GetString(5),
            AllowedModels = overrideModels ?? baseModels, IsDefault = r.GetBoolean(7),
            Enabled = r.IsDBNull(11) ? r.GetBoolean(8) : r.GetBoolean(11),
            IsOwned = string.Equals(ownerId, userId, StringComparison.Ordinal),
            CreatedAt = r.GetFieldValue<DateTimeOffset>(9), UpdatedAt = r.GetFieldValue<DateTimeOffset>(10)
        };
    }

    private static string CapInstructions(string? md) =>
        string.IsNullOrEmpty(md) ? string.Empty : (md.Length <= MaxInstructionsLength ? md : md[..MaxInstructionsLength]);

    private static List<string> NormalizeModels(List<string>? models)
    {
        if (models is null || models.Count == 0) return new List<string> { "*" };
        var clean = models.Where(m => !string.IsNullOrWhiteSpace(m)).Select(m => m.Trim()).Distinct(StringComparer.Ordinal).ToList();
        return clean.Count == 0 ? new List<string> { "*" } : clean;
    }

    private static string SanitizeSlug(string? rawSlug, string fallbackName)
    {
        var source = string.IsNullOrWhiteSpace(rawSlug) ? fallbackName : rawSlug;
        var clean = SlugRegex().Replace(source.Trim().ToLowerInvariant(), "-").Trim('-');
        if (string.IsNullOrEmpty(clean)) clean = $"skill-{Guid.NewGuid():N}"[..14];
        return clean.Length <= 80 ? clean : clean[..80];
    }

    [GeneratedRegex("[^a-z0-9_-]+")]
    private static partial Regex SlugRegex();
}
