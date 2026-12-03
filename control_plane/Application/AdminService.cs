using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed class AdminService
{
    private readonly IUserRepository _users;
    private readonly IModelPolicyRepository _policies;
    private readonly IAuditRepository _audit;
    private readonly IPasswordHasher _hasher;

    public AdminService(
        IUserRepository users,
        IModelPolicyRepository policies,
        IAuditRepository audit,
        IPasswordHasher hasher)
    {
        _users = users;
        _policies = policies;
        _audit = audit;
        _hasher = hasher;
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

    public ServiceResult CreateUser(
        User caller,
        string? email,
        string? password,
        string? name,
        string? role,
        string? plan,
        string? ipAddress)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            return new ServiceResult(400, new { error = "Email and password are required." });

        var trimmedEmail = email.Trim();
        if (trimmedEmail.Length > 256 || password.Length > 256)
            return new ServiceResult(400, new { error = "Input exceeds maximum length." });
        if (password.Length < 6)
            return new ServiceResult(400, new { error = "Password must be at least 6 characters." });

        var normalizedRole = string.IsNullOrWhiteSpace(role) ? "user" : role.Trim().ToLowerInvariant();
        if (normalizedRole is not ("admin" or "analyst" or "user"))
            return new ServiceResult(400, new { error = "Role must be admin, analyst, or user." });

        var normalizedPlan = string.IsNullOrWhiteSpace(plan) ? "free" : plan.Trim().ToLowerInvariant();
        if (normalizedPlan is not ("none" or "free" or "pro" or "enterprise"))
            return new ServiceResult(400, new { error = "Plan must be none, free, pro, or enterprise." });

        var all = _users.GetAll();
        if (all.Any(u => u.Email.Equals(trimmedEmail, StringComparison.OrdinalIgnoreCase)))
            return new ServiceResult(409, new { error = "Email already registered." });

        var user = new User
        {
            Id = $"usr_{Guid.NewGuid():N}"[..16],
            Email = trimmedEmail.ToLowerInvariant(),
            Name = string.IsNullOrWhiteSpace(name) ? trimmedEmail : name.Trim(),
            PasswordHash = _hasher.Hash(password),
            Role = normalizedRole,
            Plan = normalizedPlan,
            ActiveAccount = true,
            CreatedAt = DateTimeOffset.UtcNow
        };

        all.Add(user);
        _users.SaveAll(all);
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "admin.user.create",
            ActorId = caller.Id,
            TargetId = user.Id,
            IpAddress = ipAddress,
            Success = true,
            Detail = $"email={user.Email}, role={user.Role}, plan={user.Plan}"
        });

        return new ServiceResult(201, new { user = AuthService.PublicUser(user) });
    }

    public ServiceResult PatchUser(
        User caller,
        string id,
        bool? activeAccount,
        string? role,
        string? plan,
        string? name,
        string? email,
        string? password,
        string? ipAddress)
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
            if (normalizedPlan is not ("none" or "free" or "pro" or "enterprise"))
                return new ServiceResult(400, new { error = "Plan must be none, free, pro, or enterprise." });
            target.Plan = normalizedPlan;
        }

        if (name is not null)
        {
            var trimmedName = name.Trim();
            if (string.IsNullOrEmpty(trimmedName) || trimmedName.Length > 128)
                return new ServiceResult(400, new { error = "Name must be between 1 and 128 characters." });
            target.Name = trimmedName;
        }

        if (!string.IsNullOrWhiteSpace(email))
        {
            var trimmedEmail = email.Trim().ToLowerInvariant();
            if (trimmedEmail.Length > 256)
                return new ServiceResult(400, new { error = "Email exceeds maximum length." });
            if (all.Any(u => u.Id != target.Id && u.Email.Equals(trimmedEmail, StringComparison.OrdinalIgnoreCase)))
                return new ServiceResult(409, new { error = "Email already registered." });
            target.Email = trimmedEmail;
        }

        var passwordChanged = false;
        if (!string.IsNullOrEmpty(password))
        {
            if (password.Length < 6 || password.Length > 256)
                return new ServiceResult(400, new { error = "Password must be between 6 and 256 characters." });
            target.PasswordHash = _hasher.Hash(password);
            passwordChanged = true;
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
            Detail = $"activeAccount={target.ActiveAccount}, role={target.Role}, plan={target.Plan}, passwordChanged={passwordChanged}"
        });

        return new ServiceResult(200, new { user = AuthService.PublicUser(target) });
    }

    public ServiceResult DeleteUser(User caller, string id, string? ipAddress)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });
        if (caller.Id == id)
            return new ServiceResult(400, new { error = "Cannot delete your own admin account." });

        var all = _users.GetAll();
        var target = all.FirstOrDefault(u => u.Id == id);
        if (target is null)
            return new ServiceResult(404, new { error = "User not found." });

        all.Remove(target);
        _users.SaveAll(all);
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "admin.user.delete",
            ActorId = caller.Id,
            TargetId = target.Id,
            IpAddress = ipAddress,
            Success = true,
            Detail = $"email={target.Email}, role={target.Role}"
        });

        return new ServiceResult(200, new { deleted = true, id = target.Id });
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

    public ServiceResult TogglePolicy(
        User caller,
        string? modelId,
        string? scope,
        bool enabled,
        string? targetUserId,
        string? ipAddress)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });

        if (string.IsNullOrWhiteSpace(modelId))
            return new ServiceResult(400, new { error = "modelId is required." });

        var normalizedScope = scope?.Trim().ToLowerInvariant();
        if (normalizedScope is not ("enabled" or "recommended"))
            return new ServiceResult(400, new { error = "scope must be 'enabled' or 'recommended'." });

        var trimmedModelId = modelId.Trim();
        ModelsPolicy updated;
        try
        {
            updated = _policies.TogglePolicyAtomic(trimmedModelId, normalizedScope, enabled, targetUserId);
        }
        catch (InvalidOperationException ex)
        {
            return new ServiceResult(400, new { error = ex.Message });
        }

        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "admin.policy.toggle",
            ActorId = caller.Id,
            TargetId = string.IsNullOrWhiteSpace(targetUserId) ? trimmedModelId : targetUserId.Trim(),
            IpAddress = ipAddress,
            Success = true,
            Detail = $"model={trimmedModelId}, scope={normalizedScope}, enabled={enabled}, userId={(string.IsNullOrWhiteSpace(targetUserId) ? "global" : targetUserId.Trim())}"
        });

        return new ServiceResult(200, updated);
    }
}
