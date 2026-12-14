namespace ControlPlane.Domain;

public sealed record UserRbacPolicy
{
    public string UserId { get; init; } = string.Empty;
    public List<string> AllowedModels { get; init; } = new() { "*" };
    public bool AllowRead { get; init; } = true;
    public bool AllowWrite { get; init; }
    public bool AllowShell { get; init; }
    public bool AllowNetwork { get; init; }
    public DateTimeOffset UpdatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public sealed record UserInvitation
{
    public Guid Id { get; init; }
    public string Email { get; init; } = string.Empty;
    public string Role { get; init; } = "user";
    public string TokenHash { get; init; } = string.Empty;
    public bool CloudAccess { get; init; }
    public long? TokenLimit { get; init; }
    public string InvitedBy { get; init; } = string.Empty;
    public DateTimeOffset ExpiresAt { get; init; }
    public DateTimeOffset? UsedAt { get; init; }
    public DateTimeOffset? RevokedAt { get; init; }
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public sealed record AuditQueryFilter(
    string? UserId,
    string? Action,
    DateTimeOffset? From,
    DateTimeOffset? To,
    int Page = 1,
    int PageSize = 50);

public sealed record AuditQueryPage(
    List<AuditEntry> Items,
    int Total,
    int Page,
    int PageSize);

public interface IRbacPolicyRepository
{
    UserRbacPolicy? GetByUserId(string userId);
    void Upsert(UserRbacPolicy policy);
}

public interface IInvitationRepository
{
    List<UserInvitation> ListAll();
    UserInvitation? GetById(Guid id);
    UserInvitation? FindByTokenHash(string tokenHash);
    void Create(UserInvitation invitation);
    bool Revoke(Guid id);
    bool AcceptAtomic(Guid invitationId, User newUser, AuditEntry auditEntry);
}
