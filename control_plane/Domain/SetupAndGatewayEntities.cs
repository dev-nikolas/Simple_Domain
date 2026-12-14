namespace ControlPlane.Domain;

public sealed record InstanceSettings
{
    public bool Initialized { get; init; }
    public string InstanceName { get; init; } = "Simple Domain";
    public string DefaultLocale { get; init; } = "es";
    public string AllowedOrigins { get; init; } = string.Empty;
    public string RegistrationMode { get; init; } = "private";
    public string NetworkMode { get; init; } = "local_only";
    public string CryptoKeyVersion { get; init; } = "v2";
    public string JwtSecretEnc { get; init; } = string.Empty;
    public string DocSigningSecretEnc { get; init; } = string.Empty;
    public DateTimeOffset UpdatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public sealed record GatewayApiKey
{
    public Guid Id { get; init; }
    public string UserId { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string KeyPrefix { get; init; } = string.Empty;
    public string KeyHash { get; init; } = string.Empty;
    public string Scope { get; init; } = "gateway:chat,models";
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? LastUsedAt { get; init; }
    public DateTimeOffset? RevokedAt { get; init; }
}

public sealed record GatewayKeyVerifyUser(
    string UserId,
    string Role,
    long? TokenLimit,
    bool CloudAccess,
    bool ActiveAccount);

public interface IInstanceSettingsRepository
{
    InstanceSettings Get();
    long GetUserCount();
    bool InitializeAtomic(User rootAdmin, InstanceSettings settings, AuditEntry auditEntry);
}

public interface IGatewayKeyRepository
{
    List<GatewayApiKey> ListByUser(string userId);
    void Create(GatewayApiKey key);
    GatewayApiKey? GetById(Guid id);
    GatewayApiKey? FindActiveByPrefix(string keyPrefix);
    GatewayVerifyLookup? FindActiveWithUserByPrefix(string keyPrefix);
    bool Revoke(Guid id, string actorUserId, bool isAdmin);
    void TouchLastUsed(Guid id);
}

public sealed record GatewayVerifyLookup(GatewayApiKey Key, GatewayKeyVerifyUser User);
