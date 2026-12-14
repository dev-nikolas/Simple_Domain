namespace ControlPlane.Domain;

public sealed record RunLedgerEntry
{
    public string Id { get; init; } = string.Empty;
    public string UserId { get; init; } = string.Empty;
    public string ActionType { get; init; } = string.Empty;
    public string Target { get; init; } = string.Empty;
    public string DiffPreview { get; init; } = string.Empty;
    public string Status { get; init; } = "pending_approval";
    public bool RollbackAvailable { get; init; }
    public string RollbackRef { get; init; } = string.Empty;
    public string? ApprovedBy { get; init; }
    public string? RejectionReason { get; init; }
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public sealed record WorkspacePolicy
{
    public List<string> AllowedRoots { get; init; } = new();
    public List<string> BlockedPatterns { get; init; } = new()
    {
        ".env", ".env.*", ".git/hooks", ".git/config", ".ssh",
        "id_rsa", "id_ed25519", "*.pem", "*.key", "*.p12", "secrets/"
    };
    public bool RequireWorktreeForCode { get; init; } = true;
    public DateTimeOffset UpdatedAt { get; init; } = DateTimeOffset.UtcNow;
}

public interface IRunLedgerRepository
{
    List<RunLedgerEntry> List(string? userId);
    RunLedgerEntry? GetById(string id);
    void Create(RunLedgerEntry entry);
    bool UpdateStatus(string id, string newStatus, string? approvedBy = null, string? rejectionReason = null);
}

public interface IWorkspacePolicyRepository
{
    WorkspacePolicy Get();
    void Save(WorkspacePolicy policy);
}
