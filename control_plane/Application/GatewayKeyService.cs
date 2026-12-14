using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;

namespace ControlPlane.Application;

public sealed class GatewayKeyService
{
    private const string KeyPrefixHeader = "rlk_gw_";
    private readonly IGatewayKeyRepository _keys;
    private readonly IAuditRepository _audit;
    private readonly RedisCacheService? _redis;

    public GatewayKeyService(IGatewayKeyRepository keys, IAuditRepository audit, RedisCacheService? redis = null)
    {
        _keys = keys;
        _audit = audit;
        _redis = redis;
    }

    public object ListForUser(string userId)
    {
        var items = _keys.ListByUser(userId).Select(k => new
        {
            id = k.Id,
            name = k.Name,
            keyPrefix = k.KeyPrefix,
            scope = k.Scope,
            createdAt = k.CreatedAt,
            lastUsedAt = k.LastUsedAt,
            revokedAt = k.RevokedAt
        });
        return new { keys = items };
    }

    public ServiceResult CreateForUser(User caller, string? name, string? scope, string? ipAddress)
    {
        var cleanName = string.IsNullOrWhiteSpace(name) ? "Gateway Key" : name.Trim();
        if (cleanName.Length > 80)
            return new ServiceResult(400, new { error = "Key name exceeds 80 characters." });

        var cleanScope = string.IsNullOrWhiteSpace(scope) ? "gateway:chat,models" : scope.Trim();
        var shortId = Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToLowerInvariant();
        var secretPart = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));
        var prefix = $"{KeyPrefixHeader}{shortId}";
        var plainKey = $"{prefix}_{secretPart}";

        var key = new GatewayApiKey
        {
            Id = Guid.NewGuid(),
            UserId = caller.Id,
            Name = cleanName,
            KeyPrefix = prefix,
            KeyHash = ComputeSha256Hex(plainKey),
            Scope = cleanScope,
            CreatedAt = DateTimeOffset.UtcNow
        };

        _keys.Create(key);
        LogAudit("gateway_key.created", caller.Id, key.Id.ToString(), ipAddress, true, prefix);

        return new ServiceResult(201, new
        {
            id = key.Id,
            name = key.Name,
            keyPrefix = key.KeyPrefix,
            scope = key.Scope,
            createdAt = key.CreatedAt,
            plainKey
        });
    }

    public async Task<ServiceResult> RevokeAsync(User caller, Guid id, string? ipAddress)
    {
        var existing = _keys.GetById(id);
        if (existing is null)
            return new ServiceResult(404, new { error = "Gateway key not found." });

        var isAdmin = AdminService.IsAdmin(caller);
        if (!isAdmin && existing.UserId != caller.Id)
            return new ServiceResult(403, new { error = "Forbidden." });

        var revoked = _keys.Revoke(id, caller.Id, isAdmin);
        if (!revoked)
            return new ServiceResult(409, new { error = "Gateway key already revoked." });

        if (_redis is not null)
            await _redis.DeleteAsync($"gwkey:{existing.KeyPrefix}");

        LogAudit("gateway_key.revoked", caller.Id, id.ToString(), ipAddress, true, existing.KeyPrefix);
        return new ServiceResult(200, new { revoked = true, id });
    }

    public async Task<object> VerifyAsync(string? rawKey)
    {
        if (string.IsNullOrWhiteSpace(rawKey) || !rawKey.StartsWith(KeyPrefixHeader, StringComparison.Ordinal))
            return new { valid = false };

        var trimmed = rawKey.Trim();
        var secondUnderscore = trimmed.IndexOf('_', KeyPrefixHeader.Length);
        if (secondUnderscore <= KeyPrefixHeader.Length)
            return new { valid = false };

        var prefix = trimmed[..secondUnderscore];
        if (prefix.Length > 24)
            return new { valid = false };

        var lookup = _keys.FindActiveWithUserByPrefix(prefix);
        if (lookup is null || !lookup.User.ActiveAccount)
            return new { valid = false };

        var expectedBytes = Encoding.UTF8.GetBytes(lookup.Key.KeyHash);
        var actualBytes = Encoding.UTF8.GetBytes(ComputeSha256Hex(trimmed));
        if (expectedBytes.Length != actualBytes.Length ||
            !CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes))
            return new { valid = false };

        await ThrottledTouchLastUsedAsync(lookup.Key.Id);

        return new
        {
            valid = true,
            userId = lookup.User.UserId,
            role = lookup.User.Role,
            scope = lookup.Key.Scope,
            tokenLimit = lookup.User.TokenLimit,
            cloudAccess = lookup.User.CloudAccess
        };
    }

    private async Task ThrottledTouchLastUsedAsync(Guid keyId)
    {
        var throttleKey = $"gwkey:used:{keyId}";
        if (_redis is not null)
        {
            var alreadyTouched = await _redis.GetJsonAsync<string>(throttleKey);
            if (!string.IsNullOrEmpty(alreadyTouched))
                return;
            await _redis.SetJsonAsync(throttleKey, "1", TimeSpan.FromSeconds(60));
        }
        _keys.TouchLastUsed(keyId);
    }

    private static string ComputeSha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private void LogAudit(string action, string actorId, string? targetId, string? ip, bool success, string? detail)
    {
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = action,
            ActorId = actorId,
            TargetId = targetId,
            IpAddress = ip,
            Success = success,
            Detail = detail
        });
    }
}
