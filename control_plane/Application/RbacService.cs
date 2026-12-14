using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;

namespace ControlPlane.Application;

public sealed record ToolPermissionsDto(bool Read, bool Write, bool Shell, bool Network);

public sealed record UpdateRbacPermissionsRequest(
    string? Role,
    List<string>? AllowedModels,
    ToolPermissionsDto? ToolPermissions);

public sealed class RbacService
{
    private static readonly HashSet<string> AllowedRoles = new(StringComparer.OrdinalIgnoreCase)
    {
        "admin", "operator", "user"
    };

    private readonly IUserRepository _users;
    private readonly IRbacPolicyRepository _policies;
    private readonly IAuditRepository _audit;
    private readonly RedisCacheService? _redis;

    public RbacService(
        IUserRepository users,
        IRbacPolicyRepository policies,
        IAuditRepository audit,
        RedisCacheService? redis = null)
    {
        _users = users;
        _policies = policies;
        _audit = audit;
        _redis = redis;
    }

    public ServiceResult GetUserPermissions(string targetUserId)
    {
        var user = _users.GetById(targetUserId);
        if (user is null)
            return new ServiceResult(404, new { error = "User not found." });

        var policy = ResolveEffectivePolicy(user);
        return new ServiceResult(200, ToDto(user.Role, policy));
    }

    public async Task<ServiceResult> UpdateUserPermissionsAsync(
        User caller,
        string targetUserId,
        UpdateRbacPermissionsRequest req,
        string? ipAddress)
    {
        var user = _users.GetById(targetUserId);
        if (user is null)
            return new ServiceResult(404, new { error = "User not found." });

        if (!string.IsNullOrWhiteSpace(req.Role))
        {
            var nextRole = req.Role.Trim().ToLowerInvariant();
            if (!AllowedRoles.Contains(nextRole))
                return new ServiceResult(400, new { error = "Role must be admin, operator, or user." });
            user.Role = nextRole;
            _users.Update(user);
        }

        var current = ResolveEffectivePolicy(user);
        var updated = current with
        {
            UserId = user.Id,
            AllowedModels = req.AllowedModels is { Count: > 0 } ? req.AllowedModels : current.AllowedModels,
            AllowRead = req.ToolPermissions?.Read ?? current.AllowRead,
            AllowWrite = req.ToolPermissions?.Write ?? current.AllowWrite,
            AllowShell = req.ToolPermissions?.Shell ?? current.AllowShell,
            AllowNetwork = req.ToolPermissions?.Network ?? current.AllowNetwork,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        _policies.Upsert(updated);
        if (_redis is not null)
            await _redis.DeleteAsync($"rbac:{user.Id}");

        LogAudit("rbac.updated", caller.Id, user.Id, ipAddress, true, $"role={user.Role}");
        return new ServiceResult(200, ToDto(user.Role, updated));
    }

    public object EvaluateForGateway(string? userId, string? modelId, string? toolName, string? toolCategory)
    {
        var user = string.IsNullOrWhiteSpace(userId) ? null : _users.GetById(userId);
        if (user is null || !user.ActiveAccount)
            return new { allowed = false, code = "RBAC_MODEL_DENIED", reason = "User is missing or inactive." };

        var policy = ResolveEffectivePolicy(user);

        if (!string.IsNullOrWhiteSpace(modelId) && !IsModelAllowed(policy.AllowedModels, modelId))
        {
            LogAudit("rbac.model_denied", user.Id, modelId, null, false, "RBAC_MODEL_DENIED");
            return new { allowed = false, code = "RBAC_MODEL_DENIED", reason = $"Model '{modelId}' is not permitted for this user." };
        }

        if (!string.IsNullOrWhiteSpace(toolCategory) && !IsCategoryAllowed(policy, toolCategory))
        {
            LogAudit("rbac.tool_denied", user.Id, toolName ?? toolCategory, null, false, $"RBAC_TOOL_DENIED:{toolCategory}");
            return new { allowed = false, code = "RBAC_TOOL_DENIED", reason = $"Category '{toolCategory}' is not permitted for this user." };
        }

        return new { allowed = true, role = user.Role };
    }

    private UserRbacPolicy ResolveEffectivePolicy(User user)
    {
        var stored = _policies.GetByUserId(user.Id);
        if (stored is not null) return stored;

        var role = (user.Role ?? "user").ToLowerInvariant();
        return role switch
        {
            "admin" => new UserRbacPolicy { UserId = user.Id, AllowedModels = new() { "*" }, AllowRead = true, AllowWrite = true, AllowShell = true, AllowNetwork = true },
            "operator" => new UserRbacPolicy { UserId = user.Id, AllowedModels = new() { "*" }, AllowRead = true, AllowWrite = true, AllowShell = false, AllowNetwork = false },
            _ => new UserRbacPolicy { UserId = user.Id, AllowedModels = new() { "*" }, AllowRead = true, AllowWrite = false, AllowShell = false, AllowNetwork = false },
        };
    }

    private static bool IsModelAllowed(List<string> allowedModels, string modelId)
    {
        if (allowedModels.Count == 0) return false;
        return allowedModels.Any(m =>
            string.Equals(m, "*", StringComparison.Ordinal) ||
            string.Equals(m, modelId, StringComparison.OrdinalIgnoreCase));
    }

    private static bool IsCategoryAllowed(UserRbacPolicy policy, string rawCategory) =>
        rawCategory.Trim().ToLowerInvariant() switch
        {
            "read" => policy.AllowRead,
            "write" => policy.AllowWrite,
            "shell" => policy.AllowShell,
            "network" => policy.AllowNetwork,
            _ => false,
        };

    private static object ToDto(string role, UserRbacPolicy p) => new
    {
        userId = p.UserId,
        role,
        allowedModels = p.AllowedModels,
        toolPermissions = new
        {
            read = p.AllowRead,
            write = p.AllowWrite,
            shell = p.AllowShell,
            network = p.AllowNetwork
        },
        updatedAt = p.UpdatedAt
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
