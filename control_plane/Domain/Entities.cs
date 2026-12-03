namespace ControlPlane.Domain;

public sealed class User
{
    public string Id { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string Role { get; set; } = "user";
    public string Plan { get; set; } = "none";
    public bool ActiveAccount { get; set; }
    public bool MustChangePassword { get; set; }
    public int TokenVersion { get; set; } = 1;
    public string Language { get; set; } = "es";
    public string AvatarUrl { get; set; } = string.Empty;
    public bool EmailVerified { get; set; }
    public string? EmailVerificationToken { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? LastSeenAt { get; set; }
}

public sealed class ModelsPolicy
{
    public List<string> EnabledModels { get; set; } = new();
    public List<string> GlobalRecommended { get; set; } = new();
    public Dictionary<string, List<string>> RecommendedByUser { get; set; } = new();
}

public sealed class UsageEvent
{
    public string Id { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string ModelId { get; set; } = string.Empty;
    public long PromptTokens { get; set; }
    public long CompletionTokens { get; set; }
    public double LatencyMs { get; set; }
    public double TokPerSec { get; set; }
    public DateTimeOffset Timestamp { get; set; }
}

public sealed class AuditEntry
{
    public string Id { get; set; } = string.Empty;
    public DateTimeOffset Timestamp { get; set; }
    public string Action { get; set; } = string.Empty;
    public string ActorId { get; set; } = string.Empty;
    public string? TargetId { get; set; }
    public string? IpAddress { get; set; }
    public bool Success { get; set; }
    public string? Detail { get; set; }
}

public sealed class Plan
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public long TokensPerPeriod { get; set; }
    public long PriceCents { get; set; }
    public string Currency { get; set; } = "USD";
    public bool Active { get; set; } = true;
}

public sealed class Subscription
{
    public string Id { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string PlanId { get; set; } = "none";
    public string Status { get; set; } = "inactive"; // active | inactive | canceled
    public DateTimeOffset PeriodStart { get; set; }
    public DateTimeOffset PeriodEnd { get; set; }
    public long TokensUsed { get; set; }
    public long? CustomQuotaLimit { get; set; }
}

public sealed class TokenUsage
{
    public string Id { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string ModelId { get; set; } = string.Empty;
    public long PromptTokens { get; set; }
    public long CompletionTokens { get; set; }
    public string PeriodKey { get; set; } = string.Empty;
    public DateTimeOffset Timestamp { get; set; }
}

public sealed class TokenLedgerEntry
{
    public string Id { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public long Delta { get; set; }
    public long BalanceBefore { get; set; }
    public long BalanceAfter { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string ActorId { get; set; } = string.Empty;
    public string ReferenceId { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class UserConfig
{
    public string UserId { get; set; } = string.Empty;
    public bool EnableRelicAgent { get; set; } = true;
    public string SystemPrompt { get; set; } = string.Empty;
    public int MaxTokens { get; set; } = 1024;
    public List<string> AllowedPaths { get; set; } = new();
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class ServerNode
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string BaseUrl { get; set; } = string.Empty;
    public string Region { get; set; } = "local";
    public int MaxConcurrency { get; set; } = 4;
    public string TokenHash { get; set; } = string.Empty;
    public string Status { get; set; } = "offline";
    public DateTimeOffset? LastSeenAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed record CloudPolicy(
    List<string> AllowedPlans,
    bool AllowDockerCompose,
    List<string> AllowedRemoteHosts);
