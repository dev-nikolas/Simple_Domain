using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;
using ControlPlane.Infrastructure.Security;
using Npgsql;
using NpgsqlTypes;

namespace ControlPlane.Application;

public sealed record BackupExportPackage(
    string Version,
    DateTimeOffset CreatedAt,
    string Sha256,
    string EncryptedPayload);

public sealed record BackupRestoreRequest(
    string? Version,
    string? Sha256,
    string? EncryptedPayload);

internal sealed record BackupPlaintextSnapshot(
    ModelsPolicy ModelsPolicy,
    CloudPolicy CloudPolicy,
    WorkspacePolicy WorkspacePolicy);

public sealed class BackupService
{
    private readonly IModelPolicyRepository _models;
    private readonly ICloudPolicyRepository _cloud;
    private readonly IWorkspacePolicyRepository _workspaces;
    private readonly IAuditRepository _audit;
    private readonly AesGcmEncryptionService _encryption;
    private readonly NpgsqlDataSource? _pgDataSource;
    private readonly RedisCacheService? _redis;

    public BackupService(
        IModelPolicyRepository models,
        ICloudPolicyRepository cloud,
        IWorkspacePolicyRepository workspaces,
        IAuditRepository audit,
        AesGcmEncryptionService encryption,
        NpgsqlDataSource? pgDataSource = null,
        RedisCacheService? redis = null)
    {
        _models = models;
        _cloud = cloud;
        _workspaces = workspaces;
        _audit = audit;
        _encryption = encryption;
        _pgDataSource = pgDataSource;
        _redis = redis;
    }

    public BackupExportPackage Export(User caller, string? ipAddress)
    {
        var snapshot = new BackupPlaintextSnapshot(
            _models.Get(),
            _cloud.Get(),
            _workspaces.Get());
        var json = JsonSerializer.Serialize(snapshot);
        var encrypted = _encryption.Encrypt(json);
        var sha = ComputeSha256Hex(encrypted);

        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "backup.exported",
            ActorId = caller.Id,
            TargetId = "backup:v1",
            IpAddress = ipAddress,
            Success = true,
            Detail = $"sha256={sha[..12]}"
        });

        return new BackupExportPackage("backup:v1", DateTimeOffset.UtcNow, sha, encrypted);
    }

    public async Task<ServiceResult> RestoreAsync(
        User caller, BackupRestoreRequest req, string? ipAddress, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();
        if (string.IsNullOrWhiteSpace(req.EncryptedPayload) || string.IsNullOrWhiteSpace(req.Sha256))
            return new ServiceResult(400, new { error = "encryptedPayload and sha256 are required." });

        var expected = Encoding.UTF8.GetBytes(ComputeSha256Hex(req.EncryptedPayload));
        var provided = Encoding.UTF8.GetBytes(req.Sha256.Trim().ToLowerInvariant());
        if (expected.Length != provided.Length || !CryptographicOperations.FixedTimeEquals(expected, provided))
            return new ServiceResult(400, new { error = "Backup integrity checksum mismatch." });

        BackupPlaintextSnapshot? snapshot;
        try
        {
            var decrypted = _encryption.Decrypt(req.EncryptedPayload);
            snapshot = JsonSerializer.Deserialize<BackupPlaintextSnapshot>(decrypted);
        }
        catch
        {
            return new ServiceResult(400, new { error = "Failed to decrypt backup." });
        }

        if (snapshot is null)
            return new ServiceResult(400, new { error = "Invalid backup payload." });

        if (_pgDataSource is not null)
        {
            RestoreInTransaction(_pgDataSource, snapshot);
        }
        else
        {
            _models.Save(snapshot.ModelsPolicy);
            _cloud.Save(snapshot.CloudPolicy);
            _workspaces.Save(snapshot.WorkspacePolicy);
        }

        if (_redis is not null)
        {
            try
            {
                await _redis.DeleteAsync("models:policy");
            }
            catch
            {
                // Best-effort cache invalidation after committed restore
            }
        }

        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "backup.restored",
            ActorId = caller.Id,
            TargetId = "backup:v1",
            IpAddress = ipAddress,
            Success = true
        });

        return new ServiceResult(200, new { restored = true, version = req.Version ?? "backup:v1" });
    }

    private static void RestoreInTransaction(NpgsqlDataSource dataSource, BackupPlaintextSnapshot snapshot)
    {
        using var conn = dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var modelsPolicy = snapshot.ModelsPolicy ?? new ModelsPolicy();
        using (var modelsCmd = new NpgsqlCommand("""
            INSERT INTO models_policy (id, enabled_models, global_recommended, recommended_by_user, updated_at)
            VALUES (1, @enabled, @global_rec, @by_user, NOW())
            ON CONFLICT (id) DO UPDATE SET
                enabled_models = EXCLUDED.enabled_models,
                global_recommended = EXCLUDED.global_recommended,
                recommended_by_user = EXCLUDED.recommended_by_user,
                updated_at = NOW();
            """, conn, tx))
        {
            modelsCmd.Parameters.AddWithValue("enabled", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(modelsPolicy.EnabledModels ?? new List<string>()));
            modelsCmd.Parameters.AddWithValue("global_rec", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(modelsPolicy.GlobalRecommended ?? new List<string>()));
            modelsCmd.Parameters.AddWithValue("by_user", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(modelsPolicy.RecommendedByUser ?? new Dictionary<string, List<string>>()));
            modelsCmd.ExecuteNonQuery();
        }

        var cloudPolicy = snapshot.CloudPolicy ?? new CloudPolicy(true, new List<string>());
        using (var cloudCmd = new NpgsqlCommand("""
            INSERT INTO cloud_policies (id, allow_docker_compose, allowed_remote_hosts, updated_at)
            VALUES (1, @allow_docker_compose, @hosts, NOW())
            ON CONFLICT (id) DO UPDATE SET
                allow_docker_compose = EXCLUDED.allow_docker_compose,
                allowed_remote_hosts = EXCLUDED.allowed_remote_hosts,
                updated_at = NOW();
            """, conn, tx))
        {
            cloudCmd.Parameters.AddWithValue("allow_docker_compose", cloudPolicy.AllowDockerCompose);
            cloudCmd.Parameters.AddWithValue("hosts", NpgsqlDbType.Jsonb, JsonSerializer.Serialize(cloudPolicy.AllowedRemoteHosts ?? new List<string>()));
            cloudCmd.ExecuteNonQuery();
        }

        var wsPolicy = snapshot.WorkspacePolicy ?? new WorkspacePolicy();
        using (var wsCmd = new NpgsqlCommand("""
            INSERT INTO workspace_policies (id, allowed_roots, blocked_patterns, require_worktree_for_code, updated_at)
            VALUES (1, @roots::jsonb, @blocked::jsonb, @worktree, NOW())
            ON CONFLICT (id) DO UPDATE SET
                allowed_roots = EXCLUDED.allowed_roots,
                blocked_patterns = EXCLUDED.blocked_patterns,
                require_worktree_for_code = EXCLUDED.require_worktree_for_code,
                updated_at = NOW();
            """, conn, tx))
        {
            wsCmd.Parameters.AddWithValue("roots", JsonSerializer.Serialize(wsPolicy.AllowedRoots ?? new List<string>()));
            wsCmd.Parameters.AddWithValue("blocked", JsonSerializer.Serialize(wsPolicy.BlockedPatterns ?? new List<string>()));
            wsCmd.Parameters.AddWithValue("worktree", wsPolicy.RequireWorktreeForCode);
            wsCmd.ExecuteNonQuery();
        }

        tx.Commit();
    }

    private static string ComputeSha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }
}
