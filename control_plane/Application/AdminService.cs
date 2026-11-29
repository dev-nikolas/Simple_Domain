using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed class AdminService
{
    private readonly IUserRepository _users;
    private readonly IModelPolicyRepository _policies;
    private readonly IAuditRepository _audit;

    public AdminService(
        IUserRepository users,
        IModelPolicyRepository policies,
        IAuditRepository audit)
    {
        _users = users;
        _policies = policies;
        _audit = audit;
    }

    public static bool IsAdmin(User caller) =>
        string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase);

    public ServiceResult GetUsers(User caller)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });

        var list = _users.GetAll().Select(u => new
        {
            id = u.Id,
            email = u.Email,
            name = u.Name,
            role = u.Role,
            plan = u.Plan,
            activeAccount = u.ActiveAccount,
            createdAt = u.CreatedAt,
            lastSeenAt = u.LastSeenAt
        });
        return new ServiceResult(200, new { users = list });
    }

    public ServiceResult PatchUser(User caller, string id, bool? activeAccount, string? role, string? plan, string? ipAddress)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });

        var all = _users.GetAll();
        var target = all.FirstOrDefault(u => u.Id == id);
        if (target is null)
            return new ServiceResult(404, new { error = "User not found." });

        if (activeAccount.HasValue)
            target.ActiveAccount = activeAccount.Value;

        if (!string.IsNullOrWhiteSpace(role))
        {
            var normalized = role.Trim().ToLowerInvariant();
            if (normalized is not ("admin" or "analyst" or "user"))
                return new ServiceResult(400, new { error = "Role must be admin, analyst, or user." });
            target.Role = normalized;
        }

        if (!string.IsNullOrWhiteSpace(plan))
        {
            var normalizedPlan = plan.Trim().ToLowerInvariant();
            if (normalizedPlan is not ("none" or "pro" or "enterprise"))
                return new ServiceResult(400, new { error = "Plan must be none, pro, or enterprise." });
            target.Plan = normalizedPlan;
        }

        _users.SaveAll(all);
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "admin.user.patch",
            ActorId = caller.Id,
            TargetId = target.Id,
            IpAddress = ipAddress,
            Success = true,
            Detail = $"activeAccount={target.ActiveAccount}, role={target.Role}, plan={target.Plan}"
        });

        return new ServiceResult(200, new { user = AuthService.PublicUser(target) });
    }

    public ServiceResult GetPolicy(User caller)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });
        return new ServiceResult(200, _policies.Get());
    }

    public ServiceResult UpdatePolicy(User caller, ModelsPolicy? policy, string? ipAddress)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });
        if (policy is null) return new ServiceResult(400, new { error = "Invalid policy payload." });

        policy.EnabledModels ??= new List<string>();
        policy.GlobalRecommended ??= new List<string>();
        policy.RecommendedByUser ??= new Dictionary<string, List<string>>();

        _policies.Save(policy);
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "admin.policy.update",
            ActorId = caller.Id,
            IpAddress = ipAddress,
            Success = true,
            Detail = $"enabled={policy.EnabledModels.Count}, globalRec={policy.GlobalRecommended.Count}"
        });

        return new ServiceResult(200, policy);
    }
}
