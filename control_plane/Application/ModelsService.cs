using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed class ModelsService
{
    private readonly IModelPolicyRepository _policies;
    private readonly IExternalCredentialRepository _creds;
    private readonly ICloudProviderRepository _providers;
    private readonly IInstanceSettingsRepository _settings;

    public ModelsService(
        IModelPolicyRepository policies,
        IExternalCredentialRepository creds,
        ICloudProviderRepository providers,
        IInstanceSettingsRepository settings)
    {
        _policies = policies;
        _creds = creds;
        _providers = providers;
        _settings = settings;
    }

    public ServiceResult GetAvailable(User caller)
    {
        var isAdmin = string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase);
        if (!caller.ActiveAccount && !isAdmin)
            return new ServiceResult(403, new { error = "Account is inactive." });

        var policy = _policies.Get();
        var instance = _settings.Get();
        var airgapped = instance.Initialized && string.Equals(instance.NetworkMode, "local_only", StringComparison.OrdinalIgnoreCase);
        var cloudAllowed = !airgapped && (caller.CloudAccess || isAdmin);

        var managedCloudModels = cloudAllowed ? BuildManagedCloudModels() : new List<object>();
        var personalCloudModels = cloudAllowed ? BuildPersonalCloudModels(caller.Id) : new List<object>();

        if (isAdmin)
        {
            return new ServiceResult(200, new
            {
                enabledModels = policy.EnabledModels,
                globalRecommended = policy.GlobalRecommended,
                recommendedByUser = policy.RecommendedByUser,
                managedCloudModels,
                personalCloudModels,
                airgapped
            });
        }

        var userRecs = policy.RecommendedByUser.TryGetValue(caller.Id, out var list)
            ? list
            : new List<string>();
        var recommended = policy.GlobalRecommended
            .Concat(userRecs)
            .Where(m => policy.EnabledModels.Contains(m))
            .Distinct()
            .ToList();

        return new ServiceResult(200, new
        {
            enabledModels = policy.EnabledModels,
            recommended,
            managedCloudModels,
            personalCloudModels,
            airgapped
        });
    }

    private List<object> BuildManagedCloudModels() =>
        _providers.GetAll()
            .Where(p => p.Enabled && !string.IsNullOrEmpty(p.SecretEnc))
            .Select(p =>
            {
                var modelName = string.IsNullOrWhiteSpace(p.Deployment) ? DefaultDeploymentFor(p.Provider) : p.Deployment.Trim();
                return (object)new
                {
                    id = $"{PrefixForProvider(p.Provider)}:{modelName}",
                    provider = p.Provider,
                    label = $"{ProviderTitle(p.Provider)} ({modelName})",
                    deployment = modelName,
                    endpoint = p.Endpoint,
                    region = p.Region,
                    maskedHint = p.MaskedHint,
                    cloudScope = "org_managed"
                };
            })
            .ToList();

    private List<object> BuildPersonalCloudModels(string userId) =>
        _creds.ListByUser(userId)
            .Where(c => c.Enabled)
            .Select(c =>
            {
                var modelName = string.IsNullOrWhiteSpace(c.Deployment) ? DefaultDeploymentFor(c.Provider) : c.Deployment.Trim();
                return (object)new
                {
                    id = $"{PrefixForProvider(c.Provider)}:{modelName}",
                    credentialId = c.Id,
                    provider = c.Provider,
                    label = string.IsNullOrWhiteSpace(c.Label) ? $"{ProviderTitle(c.Provider)} ({modelName})" : c.Label,
                    deployment = modelName,
                    endpoint = c.Endpoint,
                    region = c.Region,
                    maskedHint = c.MaskedHint,
                    cloudScope = "personal_byok"
                };
            })
            .ToList();

    private static string PrefixForProvider(string provider) => provider switch
    {
        "aws_bedrock" => "bedrock",
        "azure_openai" => "azure",
        "qwen" => "qwen_cloud",
        "openai_compatible" => "openai",
        _ => provider
    };

    private static string DefaultDeploymentFor(string provider) => provider switch
    {
        "gemini" => "gemini-2.5-flash",
        "qwen" => "qwen-plus",
        "openai_compatible" => "gpt-4o-mini",
        "aws_bedrock" => "anthropic.claude-3-5-sonnet-20240620-v1:0",
        "azure_openai" => "gpt-4o",
        _ => "default"
    };

    private static string ProviderTitle(string provider) => provider switch
    {
        "gemini" => "Google Gemini",
        "qwen" => "Qwen Cloud",
        "openai_compatible" => "OpenAI-Compatible",
        "aws_bedrock" => "AWS Bedrock",
        "azure_openai" => "Azure OpenAI",
        _ => provider
    };
}
