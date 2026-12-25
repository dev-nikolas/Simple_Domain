using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Postgres;
using ControlPlane.Infrastructure.Redis;

namespace ControlPlane.Application;

public sealed record ServiceResult(int StatusCode, object Body);

public sealed class AuthService
{
    private const int MaxFailedLoginAttempts = 10;
    private static readonly TimeSpan FailedLoginWindow = TimeSpan.FromMinutes(15);

    private readonly IUserRepository _users;
    private readonly IPasswordHasher _hasher;
    private readonly ITokenService _tokens;
    private readonly IAuditRepository _audit;
    private readonly RedisCacheService? _redis;
    private readonly IInstanceSettingsRepository? _settings;
    private readonly Func<string, Task>? _publishRevocation;

    public AuthService(
        IUserRepository users,
        IPasswordHasher hasher,
        ITokenService tokens,
        IAuditRepository audit,
        RedisCacheService? redis = null,
        IInstanceSettingsRepository? settings = null,
        Func<string, Task>? publishRevocation = null)
    {
        _users = users;
        _hasher = hasher;
        _tokens = tokens;
        _audit = audit;
        _redis = redis;
        _settings = settings;
        _publishRevocation = publishRevocation;
    }

    public async Task<User?> AuthenticateTokenAsync(string? authorizationHeader, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(authorizationHeader) ||
            !authorizationHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return null;

        var token = authorizationHeader["Bearer ".Length..].Trim();
        var claims = _tokens.ValidateToken(token);
        if (claims is null) return null;

        var user = await _users.GetByIdAsync(claims.UserId, ct);
        if (user is null || user.TokenVersion != claims.TokenVersion)
            return null;

        if (!user.ActiveAccount)
            return null;

        return user;
    }

    public User? AuthenticateToken(string? authorizationHeader)
    {
        if (string.IsNullOrWhiteSpace(authorizationHeader) ||
            !authorizationHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return null;

        var token = authorizationHeader["Bearer ".Length..].Trim();
        var claims = _tokens.ValidateToken(token);
        if (claims is null) return null;

        var user = _users.GetById(claims.UserId);
        if (user is null || user.TokenVersion != claims.TokenVersion)
            return null;

        if (!user.ActiveAccount)
            return null;

        return user;
    }

    private bool PublicRegistrationEnabled()
    {
        if (_settings is not null)
        {
            var cfg = _settings.Get();
            if (cfg.Initialized)
                return string.Equals(cfg.RegistrationMode, "open", StringComparison.OrdinalIgnoreCase);
        }
        return string.Equals(Environment.GetEnvironmentVariable("ENABLE_PUBLIC_REGISTRATION"), "true", StringComparison.OrdinalIgnoreCase);
    }

    public ServiceResult Register(string? email, string? password, string? name, string? ipAddress)
    {
        if (!PublicRegistrationEnabled())
            return new ServiceResult(403, new { error = "Public registration is disabled by instance policy.", code = "REGISTRATION_DISABLED" });

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            return new ServiceResult(400, new { error = "Email and password are required." });

        var trimmedEmail = email.Trim();
        if (trimmedEmail.Length > 256 || password.Length > 256)
            return new ServiceResult(400, new { error = "Input exceeds maximum length." });

        var existing = _users.GetByIdentifier(trimmedEmail);
        if (existing is not null && existing.Email.Equals(trimmedEmail, StringComparison.OrdinalIgnoreCase))
        {
            LogAudit("auth.register", "anonymous", null, ipAddress, false, $"Duplicate email: {MaskEmail(trimmedEmail)}");
            return new ServiceResult(409, new { error = "Email already registered." });
        }

        var verificationToken = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));
        var user = new User
        {
            Id = $"usr_{Guid.NewGuid():N}"[..16],
            Email = trimmedEmail.ToLowerInvariant(),
            Name = string.IsNullOrWhiteSpace(name) ? trimmedEmail : name.Trim(),
            PasswordHash = _hasher.Hash(password),
            Role = "user",
            CloudAccess = false,
            TokenLimit = null,
            ActiveAccount = true,
            EmailVerified = false,
            EmailVerificationToken = verificationToken,
            CreatedAt = DateTimeOffset.UtcNow
        };
        _users.Create(user);

        var token = _tokens.CreateToken(user);
        LogAudit("auth.register", user.Id, user.Id, ipAddress, true, null);
        return new ServiceResult(201, new
        {
            token,
            user = PublicUser(user),
            emailVerificationRequired = true
        });
    }

    public ServiceResult VerifyEmail(string? token, string? ipAddress = null)
    {
        if (string.IsNullOrWhiteSpace(token))
            return new ServiceResult(400, new { error = "Verification token is required." });

        var trimmed = token.Trim();
        var trimmedBytes = Encoding.UTF8.GetBytes(trimmed);
        User? target;
        if (_users is PostgresUserRepository pgUsers)
        {
            target = pgUsers.GetByEmailVerificationToken(trimmed);
            if (target is not null &&
                (string.IsNullOrEmpty(target.EmailVerificationToken) ||
                 !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(target.EmailVerificationToken), trimmedBytes)))
            {
                target = null;
            }
        }
        else
        {
            target = _users.GetAll().FirstOrDefault(u =>
                !string.IsNullOrEmpty(u.EmailVerificationToken) &&
                CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(u.EmailVerificationToken), trimmedBytes));
        }

        if (target is null)
        {
            LogAudit("auth.verify_email", "anonymous", null, ipAddress, false, "Invalid verification token");
            return new ServiceResult(400, new { error = "Invalid or expired verification token." });
        }

        target.EmailVerified = true;
        target.EmailVerificationToken = null;
        _users.Update(target);

        LogAudit("auth.verify_email", target.Id, target.Id, ipAddress, true, null);
        return new ServiceResult(200, new { ok = true, emailVerified = true, user = PublicUser(target) });
    }

    public async Task<ServiceResult> LoginAsync(string? email, string? password, string? ipAddress)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            return new ServiceResult(400, new { error = "Email and password are required." });

        var identifier = email.Trim();
        var failKey = $"rl:auth:fail:{identifier.ToLowerInvariant()}";
        if (_redis is not null)
        {
            var currentFailures = await _redis.GetLongAsync(failKey);
            if (currentFailures >= MaxFailedLoginAttempts)
            {
                LogAudit("auth.login", "anonymous", null, ipAddress, false, $"Account rate-limited: {MaskEmail(identifier)}");
                return new ServiceResult(429, new { error = "Too many failed login attempts for this account. Try again later." });
            }
        }

        var user = _users.GetByIdentifier(identifier);
        if (user is null || !_hasher.Verify(password, user.PasswordHash))
        {
            if (_redis is not null)
            {
                var failures = await _redis.IncrementWithExpiryAsync(failKey, FailedLoginWindow);
                if (failures > MaxFailedLoginAttempts)
                {
                    LogAudit("auth.login", user?.Id ?? "anonymous", user?.Id, ipAddress, false, $"Account rate-limited: {MaskEmail(identifier)}");
                    return new ServiceResult(429, new { error = "Too many failed login attempts for this account. Try again later." });
                }
            }

            LogAudit("auth.login", user?.Id ?? "anonymous", user?.Id, ipAddress, false, $"Failed login for {MaskEmail(identifier)}");
            return new ServiceResult(401, new { error = "Invalid credentials." });
        }

        if (_redis is not null)
        {
            await _redis.ClearKeyAsync(failKey);
        }

        var token = _tokens.CreateToken(user);
        LogAudit("auth.login", user.Id, user.Id, ipAddress, true, null);
        return new ServiceResult(200, new { token, user = PublicUser(user) });
    }

    public async Task<ServiceResult> GetMeAsync(User caller, CancellationToken ct = default)
    {
        var target = await _users.GetByIdAsync(caller.Id, ct);
        if (target is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        var seenAt = DateTimeOffset.UtcNow;
        await _users.UpdateLastSeenAtAsync(target.Id, seenAt, ct);
        target.LastSeenAt = seenAt;

        return new ServiceResult(200, new
        {
            user = new
            {
                id = target.Id,
                email = target.Email,
                name = target.Name,
                role = target.Role,
                cloudAccess = target.CloudAccess,
                tokenLimit = target.TokenLimit,
                activeAccount = target.ActiveAccount,
                mustChangePassword = target.MustChangePassword,
                language = target.Language,
                avatarUrl = target.AvatarUrl,
                emailVerified = target.EmailVerified,
                lastSeenAt = target.LastSeenAt
            }
        });
    }

    public ServiceResult GetMe(User caller)
    {
        var target = _users.GetById(caller.Id);
        if (target is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        var seenAt = DateTimeOffset.UtcNow;
        _users.UpdateLastSeenAt(target.Id, seenAt);
        target.LastSeenAt = seenAt;

        return new ServiceResult(200, new
        {
            user = new
            {
                id = target.Id,
                email = target.Email,
                name = target.Name,
                role = target.Role,
                cloudAccess = target.CloudAccess,
                tokenLimit = target.TokenLimit,
                activeAccount = target.ActiveAccount,
                mustChangePassword = target.MustChangePassword,
                language = target.Language,
                avatarUrl = target.AvatarUrl,
                emailVerified = target.EmailVerified,
                lastSeenAt = target.LastSeenAt
            }
        });
    }

    public async Task<ServiceResult> ChangePasswordAsync(
        User caller, string? currentPassword, string? newPassword, string? ipAddress = null, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();
        if (string.IsNullOrWhiteSpace(currentPassword) || string.IsNullOrWhiteSpace(newPassword))
            return new ServiceResult(400, new { error = "Current password and new password are required." });

        if (newPassword.Length < 8)
            return new ServiceResult(400, new { error = "New password must be at least 8 characters." });

        if (newPassword.Length > 256)
            return new ServiceResult(400, new { error = "Input exceeds maximum length." });

        var target = _users.GetById(caller.Id);
        if (target is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        if (!_hasher.Verify(currentPassword, target.PasswordHash))
        {
            LogAudit("auth.change_password", caller.Id, target.Id, ipAddress, false, "Invalid current password");
            return new ServiceResult(400, new { error = "Current password is incorrect." });
        }

        target.PasswordHash = _hasher.Hash(newPassword);
        target.MustChangePassword = false;
        target.TokenVersion += 1;
        _users.Update(target);

        await InvalidateUserSessionCachesAsync(target.Id, publishRevocation: true);

        var token = _tokens.CreateToken(target);
        LogAudit("auth.change_password", caller.Id, target.Id, ipAddress, true, null);
        return new ServiceResult(200, new { ok = true, token, user = PublicUser(target) });
    }

    public async Task<ServiceResult> LogoutAllDevicesAsync(User caller, string? ipAddress = null)
    {
        var target = _users.GetById(caller.Id);
        if (target is null)
            return new ServiceResult(401, new { error = "Unauthorized." });

        target.TokenVersion += 1;
        _users.Update(target);

        await InvalidateUserSessionCachesAsync(target.Id, publishRevocation: true);

        var token = _tokens.CreateToken(target);
        LogAudit("auth.logout_all", caller.Id, target.Id, ipAddress, true, $"tokenVersion={target.TokenVersion}");
        return new ServiceResult(200, new { ok = true, token, user = PublicUser(target) });
    }

    internal async Task InvalidateUserSessionCachesAsync(string userId, bool publishRevocation)
    {
        if (_redis is not null)
        {
            await _redis.ClearKeyAsync($"auth:me:{userId}");
            await _redis.ClearKeyAsync($"rbac:{userId}");
        }

        if (publishRevocation && _publishRevocation is not null)
        {
            try
            {
                await _publishRevocation(userId);
            }
            catch
            {
                // Best-effort revocation broadcast when Redis pub/sub is unavailable
            }
        }
    }

    internal static string MaskEmail(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        var trimmed = value.Trim();
        var at = trimmed.IndexOf('@');
        if (at > 0 && at < trimmed.Length - 1)
        {
            var local = trimmed[..at];
            var domain = trimmed[(at + 1)..];
            var prefix = local.Length <= 1 ? "*" : $"{local[0]}***";
            return $"{prefix}@{domain}";
        }
        return trimmed.Length <= 1 ? "*" : $"{trimmed[0]}***";
    }

    public static object PublicUser(User u) => new
    {
        id = u.Id,
        email = u.Email,
        name = u.Name,
        role = u.Role,
        cloudAccess = u.CloudAccess,
        tokenLimit = u.TokenLimit,
        activeAccount = u.ActiveAccount,
        mustChangePassword = u.MustChangePassword,
        language = u.Language,
        avatarUrl = u.AvatarUrl,
        emailVerified = u.EmailVerified
    };

    private void LogAudit(string action, string actorId, string? targetId, string? ipAddress, bool success, string? detail) =>
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16], Timestamp = DateTimeOffset.UtcNow,
            Action = action, ActorId = actorId, TargetId = targetId,
            IpAddress = ipAddress, Success = success, Detail = detail
        });
}
