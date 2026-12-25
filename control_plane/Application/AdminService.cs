using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;

namespace ControlPlane.Application;

public sealed class AdminService
{
    private const int MinPasswordLength = 8;

    private readonly IUserRepository _users;
    private readonly IModelPolicyRepository _policies;
    private readonly IAuditRepository _audit;
    private readonly IPasswordHasher _hasher;
    private readonly RedisCacheService? _redis;
    private readonly Func<string, Task>? _publishRevocation;

    public AdminService(
        IUserRepository users,
        IModelPolicyRepository policies,
        IAuditRepository audit,
        IPasswordHasher hasher,
        RedisCacheService? redis = null,
        Func<string, Task>? publishRevocation = null)
    {
        _users = users;
        _policies = policies;
        _audit = audit;
        _hasher = hasher;
        _redis = redis;
        _publishRevocation = publishRevocation;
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
            cloudAccess = u.CloudAccess,
            tokenLimit = u.TokenLimit,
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
        bool? cloudAccess,
        long? tokenLimit,
        string? ipAddress)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            return new ServiceResult(400, new { error = "Email and password are required." });

        var trimmedEmail = email.Trim();
        if (trimmedEmail.Length > 256 || password.Length > 256)
            return new ServiceResult(400, new { error = "Input exceeds maximum length." });
        if (password.Length < MinPasswordLength)
            return new ServiceResult(400, new { error = $"Password must be at least {MinPasswordLength} characters." });

        var normalizedRole = string.IsNullOrWhiteSpace(role) ? "user" : role.Trim().ToLowerInvariant();
        if (normalizedRole is not ("admin" or "analyst" or "user"))
            return new ServiceResult(400, new { error = "Role must be admin, analyst, or user." });

        if (tokenLimit.HasValue && tokenLimit.Value < 0)
            return new ServiceResult(400, new { error = "El límite de tokens no puede ser negativo." });

        var existing = _users.GetByIdentifier(trimmedEmail);
        if (existing is not null && existing.Email.Equals(trimmedEmail, StringComparison.OrdinalIgnoreCase))
            return new ServiceResult(409, new { error = "Email already registered." });

        var user = new User
        {
            Id = $"usr_{Guid.NewGuid():N}"[..16],
            Email = trimmedEmail.ToLowerInvariant(),
            Name = string.IsNullOrWhiteSpace(name) ? trimmedEmail : name.Trim(),
            PasswordHash = _hasher.Hash(password),
            Role = normalizedRole,
            CloudAccess = cloudAccess ?? false,
            TokenLimit = tokenLimit,
            ActiveAccount = true,
            CreatedAt = DateTimeOffset.UtcNow
        };

        _users.Create(user);
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "admin.user.create",
            ActorId = caller.Id,
            TargetId = user.Id,
            IpAddress = ipAddress,
            Success = true,
            Detail = $"email={AuthService.MaskEmail(user.Email)}, role={user.Role}, cloudAccess={user.CloudAccess}, tokenLimit={user.TokenLimit?.ToString() ?? "unlimited"}"
        });

        return new ServiceResult(201, new { user = AuthService.PublicUser(user) });
    }

    public async Task<ServiceResult> PatchUserAsync(
        User caller,
        string id,
        bool? activeAccount,
        string? role,
        bool? cloudAccess,
        long? tokenLimit,
        string? name,
        string? email,
        string? password,
        string? ipAddress,
        bool clearTokenLimit = false,
        CancellationToken ct = default)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });

        var target = _users.GetById(id);
        if (target is null)
            return new ServiceResult(404, new { error = "User not found." });

        var activeAccountChanged = false;
        if (activeAccount.HasValue && activeAccount.Value != target.ActiveAccount)
        {
            target.ActiveAccount = activeAccount.Value;
            activeAccountChanged = true;
        }

        var roleChanged = false;
        if (!string.IsNullOrWhiteSpace(role))
        {
            var normalized = role.Trim().ToLowerInvariant();
            if (normalized is not ("admin" or "analyst" or "user"))
                return new ServiceResult(400, new { error = "Role must be admin, analyst, or user." });
            if (!string.Equals(target.Role, normalized, StringComparison.Ordinal))
            {
                target.Role = normalized;
                roleChanged = true;
            }
        }

        if (cloudAccess.HasValue)
            target.CloudAccess = cloudAccess.Value;

        if (clearTokenLimit)
        {
            target.TokenLimit = null;
        }
        else if (tokenLimit.HasValue)
        {
            if (tokenLimit.Value < 0)
                return new ServiceResult(400, new { error = "El límite de tokens no puede ser negativo." });
            target.TokenLimit = tokenLimit.Value;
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
            var existing = _users.GetByIdentifier(trimmedEmail);
            if (existing is not null && existing.Id != target.Id && existing.Email.Equals(trimmedEmail, StringComparison.OrdinalIgnoreCase))
                return new ServiceResult(409, new { error = "Email already registered." });
            target.Email = trimmedEmail;
        }

        var passwordChanged = false;
        if (!string.IsNullOrEmpty(password))
        {
            if (password.Length < MinPasswordLength || password.Length > 256)
                return new ServiceResult(400, new { error = $"Password must be between {MinPasswordLength} and 256 characters." });
            target.PasswordHash = _hasher.Hash(password);
            passwordChanged = true;
        }

        var shouldRevoke = activeAccountChanged || roleChanged || passwordChanged;
        if (shouldRevoke)
        {
            target.TokenVersion += 1;
        }

        _users.Update(target);
        await InvalidateUserCachesAsync(target.Id, shouldRevoke, ct);

        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "admin.user.patch",
            ActorId = caller.Id,
            TargetId = target.Id,
            IpAddress = ipAddress,
            Success = true,
            Detail = $"activeAccount={target.ActiveAccount}, role={target.Role}, cloudAccess={target.CloudAccess}, tokenLimit={target.TokenLimit?.ToString() ?? "unlimited"}, passwordChanged={passwordChanged}, tokenRevoked={shouldRevoke}"
        });

        return new ServiceResult(200, new { user = AuthService.PublicUser(target) });
    }

    private async Task InvalidateUserCachesAsync(string userId, bool revokeTokens, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();
        if (_redis is not null)
        {
            try
            {
                await _redis.ClearKeyAsync($"auth:me:{userId}");
                if (revokeTokens)
                {
                    await _redis.ClearKeyAsync($"rbac:{userId}");
                }
            }
            catch
            {
                // Best-effort cache invalidation
            }
        }

        if (revokeTokens && _publishRevocation is not null)
        {
            try
            {
                await _publishRevocation(userId);
            }
            catch
            {
                // Best-effort revocation broadcast
            }
        }
    }

    public ServiceResult DeleteUser(User caller, string id, string? ipAddress)
    {
        if (!IsAdmin(caller)) return new ServiceResult(403, new { error = "Forbidden." });
        if (caller.Id == id)
            return new ServiceResult(400, new { error = "Cannot delete your own admin account." });

        var target = _users.GetById(id);
        if (target is null)
            return new ServiceResult(404, new { error = "User not found." });

        _users.DeleteById(id);
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "admin.user.delete",
            ActorId = caller.Id,
            TargetId = target.Id,
            IpAddress = ipAddress,
            Success = true,
            Detail = $"email={AuthService.MaskEmail(target.Email)}, role={target.Role}"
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
