using ControlPlane.Domain;
using ControlPlane.Infrastructure.Security;

namespace ControlPlane.Application;

public sealed record UpsertExternalCredentialRequest(
    string? Provider,
    string? Label,
    string? Secret,
    string? Region,
    string? Endpoint,
    string? Deployment,
    int? TimeoutMs,
    long? TokenLimit,
    bool? Enabled);

public sealed record UpsertCloudProviderRequest(
    bool? Enabled,
    string? Secret,
    string? SecondarySecret,
    string? Region,
    string? Endpoint,
    string? Deployment,
    int? TimeoutMs,
    long? MonthlyTokenLimit);

public sealed class ExternalCredentialService
{
    private static readonly HashSet<string> AllowedProviders = new(StringComparer.OrdinalIgnoreCase)
    {
        "gemini", "qwen", "openai_compatible", "aws_bedrock", "azure_openai"
    };

    private readonly IExternalCredentialRepository _creds;
    private readonly ICloudProviderRepository _providers;
    private readonly IInstanceSettingsRepository _settings;
    private readonly IUserRepository _users;
    private readonly IAuditRepository _audit;
    private readonly AesGcmEncryptionService _encryption;

    public ExternalCredentialService(
        IExternalCredentialRepository creds,
        ICloudProviderRepository providers,
        IInstanceSettingsRepository settings,
        IUserRepository users,
        IAuditRepository audit,
        AesGcmEncryptionService encryption)
    {
        _creds = creds;
        _providers = providers;
        _settings = settings;
        _users = users;
        _audit = audit;
        _encryption = encryption;
    }

    public object ListForUser(string userId) => new
    {
        credentials = _creds.ListByUser(userId).Select(ToPublicDto)
    };

    public ServiceResult CreateForUser(User caller, UpsertExternalCredentialRequest req, string? ipAddress)
    {
        var provider = NormalizeProvider(req.Provider);
        if (provider is null)
            return new ServiceResult(400, new { error = "Unsupported external provider." });
        if (string.IsNullOrWhiteSpace(req.Secret))
            return new ServiceResult(400, new { error = "API secret/key is required." });

        var validationErr = ValidateProviderFields(provider, req.Region, req.Endpoint, req.Deployment);
        if (validationErr is not null)
            return new ServiceResult(400, new { error = validationErr });

        var secret = req.Secret.Trim();
        var item = new ExternalCredential
        {
            Id = Guid.NewGuid(),
            UserId = caller.Id,
            Provider = provider,
            Label = string.IsNullOrWhiteSpace(req.Label) ? provider : req.Label.Trim(),
            SecretEnc = _encryption.Encrypt(secret),
            MaskedHint = BuildMaskedHint(secret),
            Region = (req.Region ?? string.Empty).Trim(),
            Endpoint = (req.Endpoint ?? string.Empty).Trim(),
            Deployment = (req.Deployment ?? string.Empty).Trim(),
            TimeoutMs = Math.Clamp(req.TimeoutMs ?? 30000, 1000, 180000),
            TokenLimit = req.TokenLimit,
            Enabled = req.Enabled ?? true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        _creds.Create(item);
        LogAudit("external_credential.created", caller.Id, item.Id.ToString(), ipAddress, true, provider);
        return new ServiceResult(201, ToPublicDto(item));
    }

    public ServiceResult UpdateForUser(User caller, Guid id, UpsertExternalCredentialRequest req, string? ipAddress)
    {
        var existing = _creds.GetById(id);
        if (existing is null)
            return new ServiceResult(404, new { error = "External credential not found." });
        if (existing.UserId != caller.Id && !AdminService.IsAdmin(caller))
            return new ServiceResult(403, new { error = "Forbidden." });

        var newSecret = string.IsNullOrWhiteSpace(req.Secret) ? null : req.Secret.Trim();
        var updated = existing with
        {
            Label = string.IsNullOrWhiteSpace(req.Label) ? existing.Label : req.Label.Trim(),
            SecretEnc = newSecret is null ? existing.SecretEnc : _encryption.Encrypt(newSecret),
            MaskedHint = newSecret is null ? existing.MaskedHint : BuildMaskedHint(newSecret),
            Region = req.Region is null ? existing.Region : req.Region.Trim(),
            Endpoint = req.Endpoint is null ? existing.Endpoint : req.Endpoint.Trim(),
            Deployment = req.Deployment is null ? existing.Deployment : req.Deployment.Trim(),
            TimeoutMs = req.TimeoutMs.HasValue ? Math.Clamp(req.TimeoutMs.Value, 1000, 180000) : existing.TimeoutMs,
            TokenLimit = req.TokenLimit ?? existing.TokenLimit,
            Enabled = req.Enabled ?? existing.Enabled,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        _creds.Update(updated);
        LogAudit("external_credential.updated", caller.Id, id.ToString(), ipAddress, true, existing.Provider);
        return new ServiceResult(200, ToPublicDto(updated));
    }

    public ServiceResult DeleteForUser(User caller, Guid id, string? ipAddress)
    {
        var existing = _creds.GetById(id);
        if (existing is null)
            return new ServiceResult(404, new { error = "External credential not found." });
        var isAdmin = AdminService.IsAdmin(caller);
        if (!isAdmin && existing.UserId != caller.Id)
            return new ServiceResult(403, new { error = "Forbidden." });

        _creds.Delete(id, caller.Id, isAdmin);
        LogAudit("external_credential.deleted", caller.Id, id.ToString(), ipAddress, true, existing.Provider);
        return new ServiceResult(200, new { deleted = true, id });
    }

    public object ListAdminProviders() => new
    {
        providers = _providers.GetAll().Select(ToAdminDto)
    };

    public ServiceResult UpsertAdminProvider(User caller, string providerRaw, UpsertCloudProviderRequest req, string? ipAddress)
    {
        var provider = NormalizeProvider(providerRaw);
        if (provider is null)
            return new ServiceResult(400, new { error = "Unsupported cloud provider." });

        var existing = _providers.GetByProvider(provider);
        var secret = string.IsNullOrWhiteSpace(req.Secret) ? null : req.Secret.Trim();
        var sec2 = string.IsNullOrWhiteSpace(req.SecondarySecret) ? null : req.SecondarySecret.Trim();

        if (existing is null && secret is null)
            return new ServiceResult(400, new { error = "Provider secret is required on initial configuration." });

        var validationErr = ValidateProviderFields(
            provider,
            req.Region ?? existing?.Region,
            req.Endpoint ?? existing?.Endpoint,
            req.Deployment ?? existing?.Deployment);
        if (validationErr is not null)
            return new ServiceResult(400, new { error = validationErr });

        var config = new CloudProviderConfig
        {
            Provider = provider,
            Enabled = req.Enabled ?? existing?.Enabled ?? true,
            SecretEnc = secret is null ? existing!.SecretEnc : _encryption.Encrypt(secret),
            SecondarySecretEnc = sec2 is null ? (existing?.SecondarySecretEnc ?? string.Empty) : _encryption.Encrypt(sec2),
            MaskedHint = secret is null ? existing!.MaskedHint : BuildMaskedHint(secret),
            Region = (req.Region ?? existing?.Region ?? string.Empty).Trim(),
            Endpoint = (req.Endpoint ?? existing?.Endpoint ?? string.Empty).Trim(),
            Deployment = (req.Deployment ?? existing?.Deployment ?? string.Empty).Trim(),
            TimeoutMs = Math.Clamp(req.TimeoutMs ?? existing?.TimeoutMs ?? 30000, 1000, 180000),
            MonthlyTokenLimit = req.MonthlyTokenLimit ?? existing?.MonthlyTokenLimit,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        _providers.Upsert(config);
        LogAudit("cloud_provider.upserted", caller.Id, provider, ipAddress, true, $"enabled={config.Enabled}");
        return new ServiceResult(200, ToAdminDto(config));
    }

    public ServiceResult DeleteAdminProvider(User caller, string providerRaw, string? ipAddress)
    {
        var provider = NormalizeProvider(providerRaw);
        if (provider is null)
            return new ServiceResult(400, new { error = "Unsupported cloud provider." });

        var deleted = _providers.Delete(provider);
        if (!deleted)
            return new ServiceResult(404, new { error = "Cloud provider config not found." });

        LogAudit("cloud_provider.deleted", caller.Id, provider, ipAddress, true, null);
        return new ServiceResult(200, new { deleted = true, provider });
    }

    public object ResolveForGateway(string? userId, string? providerRaw, Guid? credentialId)
    {
        var cfg = _settings.Get();
        if (cfg.Initialized && string.Equals(cfg.NetworkMode, "local_only", StringComparison.OrdinalIgnoreCase))
            return new { allowed = false, code = "AIRGAPPED_MODE_ACTIVE", error = "Instance is configured in local_only (air-gapped) mode." };

        var user = string.IsNullOrWhiteSpace(userId) ? null : _users.GetById(userId);
        if (user is null || !user.ActiveAccount)
            return new { allowed = false, code = "CLOUD_ACCESS_BLOCKED", error = "User is missing or inactive." };
        if (!user.CloudAccess && !AdminService.IsAdmin(user))
            return new { allowed = false, code = "CLOUD_ACCESS_BLOCKED", error = "User does not have cloud_access permission." };

        var provider = NormalizeProvider(providerRaw);
        if (provider is null)
            return new { allowed = false, code = "EXTERNAL_CREDENTIAL_MISSING", error = "Unsupported external provider." };

        var personal = _creds.FindEnabledForUser(user.Id, provider, credentialId);
        if (personal is not null)
        {
            return new
            {
                allowed = true,
                source = "user_byok",
                provider = personal.Provider,
                secret = _encryption.Decrypt(personal.SecretEnc),
                secondarySecret = string.Empty,
                region = personal.Region,
                endpoint = personal.Endpoint,
                deployment = personal.Deployment,
                timeoutMs = personal.TimeoutMs,
                tokenLimit = personal.TokenLimit ?? user.TokenLimit
            };
        }

        var org = _providers.GetByProvider(provider);
        if (org is not null && org.Enabled && !string.IsNullOrEmpty(org.SecretEnc))
        {
            return new
            {
                allowed = true,
                source = "org_provider",
                provider = org.Provider,
                secret = _encryption.Decrypt(org.SecretEnc),
                secondarySecret = string.IsNullOrEmpty(org.SecondarySecretEnc) ? string.Empty : _encryption.Decrypt(org.SecondarySecretEnc),
                region = org.Region,
                endpoint = org.Endpoint,
                deployment = org.Deployment,
                timeoutMs = org.TimeoutMs,
                tokenLimit = org.MonthlyTokenLimit ?? user.TokenLimit
            };
        }

        return new { allowed = false, code = "EXTERNAL_CREDENTIAL_MISSING", error = $"No active credential configured for {provider}." };
    }

    private static string? NormalizeProvider(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var clean = raw.Trim().ToLowerInvariant();
        return AllowedProviders.Contains(clean) ? clean : null;
    }

    private static string? ValidateProviderFields(string provider, string? region, string? endpoint, string? deployment)
    {
        if (provider == "aws_bedrock" && string.IsNullOrWhiteSpace(region))
            return "AWS Bedrock requires region (e.g., us-east-1).";
        if (provider == "azure_openai" && (string.IsNullOrWhiteSpace(endpoint) || string.IsNullOrWhiteSpace(deployment)))
            return "Azure OpenAI requires endpoint and deployment.";
        return null;
    }

    private static string BuildMaskedHint(string secret)
    {
        if (secret.Length <= 8) return "••••";
        return $"{secret[..4]}••••{secret[^4..]}";
    }

    private static object ToPublicDto(ExternalCredential c) => new
    {
        id = c.Id,
        provider = c.Provider,
        label = c.Label,
        maskedHint = c.MaskedHint,
        region = c.Region,
        endpoint = c.Endpoint,
        deployment = c.Deployment,
        timeoutMs = c.TimeoutMs,
        tokenLimit = c.TokenLimit,
        enabled = c.Enabled,
        createdAt = c.CreatedAt,
        updatedAt = c.UpdatedAt
    };

    private static object ToAdminDto(CloudProviderConfig c) => new
    {
        provider = c.Provider,
        enabled = c.Enabled,
        maskedHint = c.MaskedHint,
        region = c.Region,
        endpoint = c.Endpoint,
        deployment = c.Deployment,
        timeoutMs = c.TimeoutMs,
        monthlyTokenLimit = c.MonthlyTokenLimit,
        updatedAt = c.UpdatedAt
    };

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
