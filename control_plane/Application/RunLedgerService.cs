using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed record RecordRunLedgerRequest(
    string? UserId,
    string? ActionType,
    string? Target,
    string? DiffPreview,
    bool? RollbackAvailable,
    string? RollbackRef);

public sealed record UpdateWorkspacePolicyRequest(
    List<string>? AllowedRoots,
    List<string>? BlockedPatterns,
    bool? RequireWorktreeForCode);

public sealed class RunLedgerService
{
    private readonly IRunLedgerRepository _ledger;
    private readonly IWorkspacePolicyRepository _workspaces;
    private readonly IAuditRepository _audit;

    public RunLedgerService(
        IRunLedgerRepository ledger,
        IWorkspacePolicyRepository workspaces,
        IAuditRepository audit)
    {
        _ledger = ledger;
        _workspaces = workspaces;
        _audit = audit;
    }

    public object ListForCaller(User caller)
    {
        var filterUser = AdminService.IsAdmin(caller) ? null : caller.Id;
        return new { items = _ledger.List(filterUser) };
    }

    public RunLedgerEntry? GetInternal(string id) => _ledger.GetById(id);

    public ServiceResult RecordInternal(RecordRunLedgerRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.UserId) || string.IsNullOrWhiteSpace(req.ActionType))
            return new ServiceResult(400, new { error = "userId and actionType are required." });

        var entry = new RunLedgerEntry
        {
            Id = $"run_{Guid.NewGuid():N}"[..16],
            UserId = req.UserId.Trim(),
            ActionType = req.ActionType.Trim(),
            Target = (req.Target ?? string.Empty).Trim(),
            DiffPreview = req.DiffPreview ?? string.Empty,
            Status = "pending_approval",
            RollbackAvailable = req.RollbackAvailable ?? false,
            RollbackRef = (req.RollbackRef ?? string.Empty).Trim(),
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        _ledger.Create(entry);
        return new ServiceResult(201, entry);
    }

    public ServiceResult Approve(User caller, string id, string? ipAddress)
    {
        var entry = _ledger.GetById(id);
        if (entry is null) return new ServiceResult(404, new { error = "Run ledger entry not found." });
        if (!AdminService.IsAdmin(caller) && entry.UserId != caller.Id)
            return new ServiceResult(403, new { error = "Forbidden." });
        if (entry.Status != "pending_approval")
            return new ServiceResult(409, new { error = $"Cannot approve entry in status '{entry.Status}'." });

        _ledger.UpdateStatus(id, "approved", approvedBy: caller.Id);
        LogAudit("run_ledger.approved", caller.Id, id, ipAddress, true, entry.ActionType);
        return new ServiceResult(200, _ledger.GetById(id)!);
    }

    public ServiceResult Reject(User caller, string id, string? reason, string? ipAddress)
    {
        var entry = _ledger.GetById(id);
        if (entry is null) return new ServiceResult(404, new { error = "Run ledger entry not found." });
        if (!AdminService.IsAdmin(caller) && entry.UserId != caller.Id)
            return new ServiceResult(403, new { error = "Forbidden." });
        if (entry.Status != "pending_approval")
            return new ServiceResult(409, new { error = $"Cannot reject entry in status '{entry.Status}'." });

        _ledger.UpdateStatus(id, "rejected", rejectionReason: reason);
        LogAudit("run_ledger.rejected", caller.Id, id, ipAddress, true, reason);
        return new ServiceResult(200, _ledger.GetById(id)!);
    }

    public ServiceResult Rollback(User caller, string id, string? ipAddress)
    {
        var entry = _ledger.GetById(id);
        if (entry is null) return new ServiceResult(404, new { error = "Run ledger entry not found." });
        if (!AdminService.IsAdmin(caller) && entry.UserId != caller.Id)
            return new ServiceResult(403, new { error = "Forbidden." });
        if (!entry.RollbackAvailable)
            return new ServiceResult(409, new { error = "Rollback is not available for this action.", code = "ROLLBACK_UNAVAILABLE" });
        if (entry.Status is not ("executed" or "approved"))
            return new ServiceResult(409, new { error = $"Cannot rollback entry in status '{entry.Status}'.", code = "ROLLBACK_UNAVAILABLE" });

        _ledger.UpdateStatus(id, "rolled_back");
        LogAudit("run_ledger.rolled_back", caller.Id, id, ipAddress, true, entry.RollbackRef);
        return new ServiceResult(200, _ledger.GetById(id)!);
    }

    public WorkspacePolicy GetWorkspacePolicy() => _workspaces.Get();

    public WorkspacePolicy UpdateWorkspacePolicy(User caller, UpdateWorkspacePolicyRequest req, string? ipAddress)
    {
        var current = _workspaces.Get();
        var updated = current with
        {
            AllowedRoots = req.AllowedRoots ?? current.AllowedRoots,
            BlockedPatterns = req.BlockedPatterns is { Count: > 0 } ? req.BlockedPatterns : current.BlockedPatterns,
            RequireWorktreeForCode = req.RequireWorktreeForCode ?? current.RequireWorktreeForCode,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        _workspaces.Save(updated);
        LogAudit("workspace_policy.updated", caller.Id, "workspace_policies", ipAddress, true, null);
        return updated;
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
