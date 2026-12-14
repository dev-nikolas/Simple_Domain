using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed record CreateInvitationRequest(
    string? Email,
    string? Role,
    int? ExpiresInHours,
    bool? CloudAccess,
    long? TokenLimit);

public sealed record AcceptInvitationRequest(
    string? Token,
    string? Name,
    string? Password);

public sealed class InvitationService
{
    private const string TokenPrefix = "rlk_inv_";
    private readonly IInvitationRepository _invitations;
    private readonly IUserRepository _users;
    private readonly IPasswordHasher _hasher;
    private readonly ITokenService _tokens;
    private readonly IAuditRepository _audit;

    public InvitationService(
        IInvitationRepository invitations,
        IUserRepository users,
        IPasswordHasher hasher,
        ITokenService tokens,
        IAuditRepository audit)
    {
        _invitations = invitations;
        _users = users;
        _hasher = hasher;
        _tokens = tokens;
        _audit = audit;
    }

    public object ListAll() => new
    {
        invitations = _invitations.ListAll().Select(i => new
        {
            id = i.Id,
            email = i.Email,
            role = i.Role,
            cloudAccess = i.CloudAccess,
            tokenLimit = i.TokenLimit,
            invitedBy = i.InvitedBy,
            expiresAt = i.ExpiresAt,
            usedAt = i.UsedAt,
            revokedAt = i.RevokedAt,
            createdAt = i.CreatedAt
        })
    };

    public ServiceResult Create(User caller, CreateInvitationRequest req, string? ipAddress)
    {
        if (string.IsNullOrWhiteSpace(req.Email) || !req.Email.Contains('@'))
            return new ServiceResult(400, new { error = "Valid email is required." });

        var email = req.Email.Trim().ToLowerInvariant();
        if (_users.GetByIdentifier(email) is not null)
            return new ServiceResult(409, new { error = "A user with this email already exists." });

        var role = (req.Role ?? "user").Trim().ToLowerInvariant();
        if (role is not ("admin" or "operator" or "user"))
            return new ServiceResult(400, new { error = "Role must be admin, operator, or user." });

        var hours = Math.Clamp(req.ExpiresInHours ?? 72, 1, 720);
        var inviteToken = $"{TokenPrefix}{Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32))}";
        var inv = new UserInvitation
        {
            Id = Guid.NewGuid(),
            Email = email,
            Role = role,
            TokenHash = ComputeSha256Hex(inviteToken),
            CloudAccess = req.CloudAccess ?? false,
            TokenLimit = req.TokenLimit,
            InvitedBy = caller.Id,
            ExpiresAt = DateTimeOffset.UtcNow.AddHours(hours),
            CreatedAt = DateTimeOffset.UtcNow
        };

        _invitations.Create(inv);
        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "invitation.created",
            ActorId = caller.Id,
            TargetId = inv.Id.ToString(),
            IpAddress = ipAddress,
            Success = true,
            Detail = $"email={email};role={role}"
        });

        return new ServiceResult(201, new
        {
            id = inv.Id,
            email = inv.Email,
            role = inv.Role,
            expiresAt = inv.ExpiresAt,
            inviteToken
        });
    }

    public ServiceResult Revoke(User caller, Guid id, string? ipAddress)
    {
        var ok = _invitations.Revoke(id);
        if (!ok)
            return new ServiceResult(404, new { error = "Invitation not found or already used/revoked." });

        _audit.Append(new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "invitation.revoked",
            ActorId = caller.Id,
            TargetId = id.ToString(),
            IpAddress = ipAddress,
            Success = true
        });
        return new ServiceResult(200, new { revoked = true, id });
    }

    public ServiceResult Accept(AcceptInvitationRequest req, string? ipAddress)
    {
        if (string.IsNullOrWhiteSpace(req.Token) || !req.Token.Trim().StartsWith(TokenPrefix, StringComparison.Ordinal))
            return new ServiceResult(400, new { error = "Invalid invitation token.", code = "INVITATION_INVALID_OR_EXPIRED" });

        if (string.IsNullOrWhiteSpace(req.Password) || !IsStrongPassword(req.Password))
            return new ServiceResult(400, new { error = "Password must be at least 12 characters with uppercase, lowercase, and a number or symbol." });

        var hash = ComputeSha256Hex(req.Token.Trim());
        var inv = _invitations.FindByTokenHash(hash);
        if (inv is null || inv.UsedAt.HasValue || inv.RevokedAt.HasValue || inv.ExpiresAt <= DateTimeOffset.UtcNow)
            return new ServiceResult(410, new { error = "Invitation is invalid, revoked, or expired.", code = "INVITATION_INVALID_OR_EXPIRED" });

        var newUser = new User
        {
            Id = $"usr_{Guid.NewGuid():N}"[..16],
            Email = inv.Email,
            Name = string.IsNullOrWhiteSpace(req.Name) ? inv.Email.Split('@')[0] : req.Name.Trim(),
            PasswordHash = _hasher.Hash(req.Password),
            Role = inv.Role,
            CloudAccess = inv.CloudAccess,
            TokenLimit = inv.TokenLimit,
            ActiveAccount = true,
            MustChangePassword = false,
            TokenVersion = 1,
            Language = "es",
            EmailVerified = true,
            CreatedAt = DateTimeOffset.UtcNow
        };

        var audit = new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "invitation.accepted",
            ActorId = newUser.Id,
            TargetId = inv.Id.ToString(),
            IpAddress = ipAddress,
            Success = true,
            Detail = $"email={newUser.Email};role={newUser.Role}"
        };

        if (!_invitations.AcceptAtomic(inv.Id, newUser, audit))
            return new ServiceResult(410, new { error = "Invitation is invalid or already used.", code = "INVITATION_INVALID_OR_EXPIRED" });

        var jwt = _tokens.CreateToken(newUser);
        return new ServiceResult(201, new
        {
            token = jwt,
            user = new
            {
                id = newUser.Id,
                email = newUser.Email,
                name = newUser.Name,
                role = newUser.Role,
                cloudAccess = newUser.CloudAccess,
                tokenLimit = newUser.TokenLimit,
                activeAccount = newUser.ActiveAccount
            }
        });
    }

    private static bool IsStrongPassword(string password)
    {
        if (password.Length < 12) return false;
        bool u = false, l = false, d = false;
        foreach (var ch in password)
        {
            if (char.IsUpper(ch)) u = true;
            else if (char.IsLower(ch)) l = true;
            else if (char.IsDigit(ch) || char.IsSymbol(ch) || char.IsPunctuation(ch)) d = true;
        }
        return u && l && d;
    }

    private static string ComputeSha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }
}
