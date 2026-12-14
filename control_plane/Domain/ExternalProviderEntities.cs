namespace ControlPlane.Domain;

public sealed record ExternalCredential
{
    public Guid Id { get; init; }
    public string UserId { get; init; } = string.Empty;
    public string Provider { get; init; } = string.Empty;
    public string Label { get; init; } = string.Empty;
    public string SecretEnc { get; init; } = string.Empty;
    public string MaskedHint { get; init; } = "••••";
    public string Region { get; init; } = string.Empty;
    public string Endpoint { get; init; } = string.Empty;
    public string Deployment { get; init; } = string.Empty;
    public int TimeoutMs { get; init; } = 30000;
    public long? TokenLimit { get; init; }
    public bool Enabled { get; init; } = true;
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public sealed record CloudProviderConfig
{
    public string Provider { get; init; } = string.Empty;
    public bool Enabled { get; init; }
    public string SecretEnc { get; init; } = string.Empty;
    public string SecondarySecretEnc { get; init; } = string.Empty;
    public string MaskedHint { get; init; } = "••••";
    public string Region { get; init; } = string.Empty;
    public string Endpoint { get; init; } = string.Empty;
    public string Deployment { get; init; } = string.Empty;
    public int TimeoutMs { get; init; } = 30000;
    public long? MonthlyTokenLimit { get; init; }
    public DateTimeOffset UpdatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public interface IExternalCredentialRepository
{
    List<ExternalCredential> ListByUser(string userId);
    ExternalCredential? GetById(Guid id);
    ExternalCredential? FindEnabledForUser(string userId, string provider, Guid? credentialId);
    void Create(ExternalCredential credential);
    bool Update(ExternalCredential credential);
    bool Delete(Guid id, string actorUserId, bool isAdmin);
}

public interface ICloudProviderRepository
{
    List<CloudProviderConfig> GetAll();
    CloudProviderConfig? GetByProvider(string provider);
    void Upsert(CloudProviderConfig config);
    bool Delete(string provider);
}
