using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Security;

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

    public BackupService(
        IModelPolicyRepository models,
        ICloudPolicyRepository cloud,
        IWorkspacePolicyRepository workspaces,
        IAuditRepository audit,
        AesGcmEncryptionService encryption)
    {
        _models = models;
        _cloud = cloud;
        _workspaces = workspaces;
        _audit = audit;
        _encryption = encryption;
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

    public ServiceResult Restore(User caller, BackupRestoreRequest req, string? ipAddress)
    {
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
        catch (Exception ex)
        {
            return new ServiceResult(400, new { error = $"Failed to decrypt backup: {ex.Message}" });
        }

        if (snapshot is null)
            return new ServiceResult(400, new { error = "Invalid backup payload." });

        _models.Save(snapshot.ModelsPolicy);
        _cloud.Save(snapshot.CloudPolicy);
        _workspaces.Save(snapshot.WorkspacePolicy);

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

    private static string ComputeSha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }
}
