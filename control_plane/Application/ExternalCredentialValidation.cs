using ControlPlane.Domain;

namespace ControlPlane.Application;

internal static class ExternalCredentialValidation
{
    private static readonly HashSet<string> AllowedProviders = new(StringComparer.OrdinalIgnoreCase)
    {
        "gemini", "qwen", "openai_compatible", "aws_bedrock", "azure_openai"
    };

    public static string? NormalizeProvider(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var clean = raw.Trim().ToLowerInvariant();
        return AllowedProviders.Contains(clean) ? clean : null;
    }

    public static string? ValidateProviderFields(string provider, string? region, string? endpoint, string? deployment)
    {
        if (provider == "aws_bedrock" && string.IsNullOrWhiteSpace(region))
            return "AWS Bedrock requires region (e.g., us-east-1).";
        if (provider == "azure_openai" && (string.IsNullOrWhiteSpace(endpoint) || string.IsNullOrWhiteSpace(deployment)))
            return "Azure OpenAI requires endpoint and deployment.";
        return null;
    }

    public static string BuildMaskedHint(string secret) =>
        secret.Length <= 8 ? "••••" : $"{secret[..4]}••••{secret[^4..]}";

    public static object ToPublicDto(ExternalCredential c) => new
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

    public static object ToAdminDto(CloudProviderConfig c) => new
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
}
