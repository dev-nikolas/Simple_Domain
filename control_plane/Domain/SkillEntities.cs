namespace ControlPlane.Domain;

public sealed class SkillRecord
{
    public string Id { get; set; } = string.Empty;
    public string? OwnerUserId { get; set; }
    public string Slug { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string InstructionsMd { get; set; } = string.Empty;
    public List<string> AllowedModels { get; set; } = new() { "*" };
    public bool IsDefault { get; set; }
    public bool Enabled { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class EffectiveSkillRecord
{
    public string Id { get; set; } = string.Empty;
    public string? OwnerUserId { get; set; }
    public string Slug { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string InstructionsMd { get; set; } = string.Empty;
    public List<string> AllowedModels { get; set; } = new() { "*" };
    public bool IsDefault { get; set; }
    public bool Enabled { get; set; } = true;
    public bool IsOwned { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public sealed record SkillSeedItem(
    string Slug,
    string Name,
    string Description,
    string InstructionsMd,
    List<string>? AllowedModels = null,
    bool Enabled = true);

public sealed record ConnectorStateRecord(
    string ConnectorId,
    bool Enabled,
    string? UpdatedBy,
    DateTimeOffset UpdatedAt);
