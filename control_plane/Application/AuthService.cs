using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed record ServiceResult(int StatusCode, object Body);

public sealed class AuthService
{
    private readonly IUserRepository _users;
    private readonly IPasswordHasher _hasher;
    private readonly ITokenService _tokens;
    private readonly IAuditRepository _audit;

    public AuthService(
        IUserRepository users,
        IPasswordHasher hasher,
        ITokenService tokens,
        IAuditRepository audit)
    {
        _users = users;
        _hasher = hasher;
        _tokens = tokens;
        _audit = audit;
    }

    public User? AuthenticateToken(string? authorizationHeader)
    {
        if (string.IsNullOrWhiteSpace(authorizationHeader) ||
            !authorizationHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return null;

        var token = authorizationHeader["Bearer ".Length..].Trim();
        var userId = _tokens.ValidateTokenAndGetUserId(token);
        if (string.IsNullOrEmpty(userId)) return null;

        return _users.GetById(userId);
    }

    public ServiceResult Register(string? email, string? password, string? name, string? ipAddress)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            return new ServiceResult(400, new { error = "Email and password are required." });

        var trimmedEmail = email.Trim();
        if (trimmedEmail.Length > 256 || password.Length > 256)
            return new ServiceResult(400, new { error = "Input exceeds maximum length." });

        var all = _users.GetAll();
        if (all.Any(u => u.Email.Equals(trimmedEmail, StringComparison.OrdinalIgnoreCase)))
        {
            LogAudit("auth.register", "anonymous", null, ipAddress, false, $"Duplicate email: {trimmedEmail}");
            return new ServiceResult(409, new { error = "Email already registered." });
        }

        var user = new User
        {
            Id = $"usr_{Guid.NewGuid():N}"[..16],
            Email = trimmedEmail.ToLowerInvariant(),
            Name = string.IsNullOrWhiteSpace(name) ? trimmedEmail : name.Trim(),
            PasswordHash = _hasher.Hash(password),
            Role = "user",
            Plan = "free",
            ActiveAccount = true,
            CreatedAt = DateTimeOffset.UtcNow
        };
        all.Add(user);
        _users.SaveAll(all);

        var token = _tokens.CreateToken(user);
        LogAudit("auth.register", user.Id, user.Id, ipAddress, true, null);
        return new ServiceResult(201, new { token, user = PublicUser(user) });
    }

    public ServiceResult Login(string? email, string? password, string? ipAddress)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            return new ServiceResult(400, new { error = "Email and password are required." });

        var identifier = email.Trim();
        var user = _users.GetByIdentifier(identifier);
        if (user is null || !_hasher.Verify(password, user.PasswordHash))
        {
            LogAudit("auth.login", user?.Id ?? "anonymous", user?.Id, ipAddress, false, $"Failed login for {identifier}");
            return new ServiceResult(401, new { error = "Invalid credentials." });
        }

        var token = _tokens.CreateToken(user);
        LogAudit("auth.login", user.Id, user.Id, ipAddress, true, null);
        return new ServiceResult(200, new { token, user = PublicUser(user) });
    }

    public ServiceResult GetMe(User caller)
    {
        var all = _users.GetAll();
        var target = all.FirstOrDefault(u => u.Id == caller.Id);
        if (target is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        target.LastSeenAt = DateTimeOffset.UtcNow;
        _users.SaveAll(all);

        return new ServiceResult(200, new
        {
            user = new
            {
                id = target.Id,
                email = target.Email,
                name = target.Name,
                role = target.Role,
                plan = target.Plan,
                activeAccount = target.ActiveAccount,
                lastSeenAt = target.LastSeenAt
            }
        });
    }

    public ServiceResult UpgradePlan(User caller, string? plan, string? ipAddress)
    {
        if (string.IsNullOrWhiteSpace(plan))
            return new ServiceResult(400, new { error = "Plan is required." });

        var normalized = plan.Trim().ToLowerInvariant();
        if (normalized is not ("pro" or "enterprise"))
            return new ServiceResult(400, new { error = "Plan must be pro or enterprise." });

        var all = _users.GetAll();
        var target = all.FirstOrDefault(u => u.Id == caller.Id);
        if (target is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        target.Plan = normalized;
        target.ActiveAccount = true;
        _users.SaveAll(all);

        LogAudit("billing.upgrade", caller.Id, target.Id, ipAddress, true, $"plan={target.Plan}");
        return new ServiceResult(200, new { user = PublicUser(target) });
    }

    public static object PublicUser(User u) => new
    {
        id = u.Id,
        email = u.Email,
        name = u.Name,
        role = u.Role,
        plan = u.Plan,
        activeAccount = u.ActiveAccount
    };

    private void LogAudit(string action, string actorId, string? targetId, string? ipAddress, bool success, string? detail)
    {
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = action,
            ActorId = actorId,
            TargetId = targetId,
            IpAddress = ipAddress,
            Success = success,
            Detail = detail
        });
    }
}
