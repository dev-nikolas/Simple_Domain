using ControlPlane.Domain;
using ControlPlane.Infrastructure;
using ControlPlane.Infrastructure.Security;

namespace ControlPlane.Application;

public sealed record SetupInitializeRequest(
    string? Locale,
    string? JwtSecret,
    string? DocSigningSecret,
    string? AdminName,
    string? AdminEmail,
    string? AdminPassword,
    string? InstanceName,
    string? AllowedOrigins,
    string? RegistrationMode,
    string? NetworkMode);

public sealed class SetupService
{
    private readonly IInstanceSettingsRepository _settings;
    private readonly IPasswordHasher _hasher;
    private readonly AesGcmEncryptionService _encryption;
    private readonly HmacTokenService _tokens;

    public SetupService(
        IInstanceSettingsRepository settings,
        IPasswordHasher hasher,
        AesGcmEncryptionService encryption,
        HmacTokenService tokens)
    {
        _settings = settings;
        _hasher = hasher;
        _encryption = encryption;
        _tokens = tokens;
    }

    public object GetStatus()
    {
        var cfg = _settings.Get();
        var userCount = _settings.GetUserCount();
        var initialized = cfg.Initialized || userCount > 0;
        return new
        {
            initialized,
            requiresSetup = !initialized,
            instanceName = cfg.InstanceName,
            defaultLocale = cfg.DefaultLocale,
            registrationMode = cfg.RegistrationMode,
            networkMode = cfg.NetworkMode
        };
    }

    public ServiceResult Initialize(SetupInitializeRequest req, string? ipAddress)
    {
        var validationError = ValidateRequest(req);
        if (validationError is not null)
            return new ServiceResult(400, new { error = validationError });

        var locale = req.Locale is "en" or "es" ? req.Locale : "es";
        var regMode = req.RegistrationMode is "open" or "private" ? req.RegistrationMode : "private";
        var netMode = req.NetworkMode is "hybrid" or "local_only" ? req.NetworkMode : "local_only";

        var jwtSecret = string.IsNullOrWhiteSpace(req.JwtSecret)
            ? AesGcmEncryptionService.GenerateRandomSecretBase64Url(32)
            : req.JwtSecret.Trim();
        var docSecret = string.IsNullOrWhiteSpace(req.DocSigningSecret)
            ? AesGcmEncryptionService.GenerateRandomSecretBase64Url(32)
            : req.DocSigningSecret.Trim();

        var admin = new User
        {
            Id = $"usr_admin_{Guid.NewGuid():N}"[..16],
            Email = req.AdminEmail!.Trim().ToLowerInvariant(),
            Name = string.IsNullOrWhiteSpace(req.AdminName) ? "Administrador" : req.AdminName.Trim(),
            PasswordHash = _hasher.Hash(req.AdminPassword!),
            Role = "admin",
            CloudAccess = true,
            TokenLimit = null,
            ActiveAccount = true,
            MustChangePassword = false,
            TokenVersion = 1,
            Language = locale,
            EmailVerified = true,
            CreatedAt = DateTimeOffset.UtcNow
        };

        var settings = new InstanceSettings
        {
            Initialized = true,
            InstanceName = string.IsNullOrWhiteSpace(req.InstanceName) ? "Simple Domain" : req.InstanceName.Trim(),
            DefaultLocale = locale,
            AllowedOrigins = (req.AllowedOrigins ?? string.Empty).Trim(),
            RegistrationMode = regMode,
            NetworkMode = netMode,
            CryptoKeyVersion = "v2",
            JwtSecretEnc = _encryption.Encrypt(jwtSecret),
            DocSigningSecretEnc = _encryption.Encrypt(docSecret),
            UpdatedAt = DateTimeOffset.UtcNow
        };

        var audit = new AuditEntry
        {
            Id = $"aud_{Guid.NewGuid():N}"[..16],
            Timestamp = DateTimeOffset.UtcNow,
            Action = "setup.initialized",
            ActorId = admin.Id,
            TargetId = "instance_settings",
            IpAddress = ipAddress,
            Success = true,
            Detail = $"instance={settings.InstanceName};reg={regMode};net={netMode}"
        };

        if (!_settings.InitializeAtomic(admin, settings, audit))
            return new ServiceResult(409, new { error = "Instance is already initialized.", code = "ALREADY_INITIALIZED" });

        _tokens.UpdateSecret(jwtSecret);
        var token = _tokens.CreateToken(admin);
        return new ServiceResult(201, new
        {
            initialized = true,
            requiresSetup = false,
            token,
            admin = new { id = admin.Id, email = admin.Email, name = admin.Name, role = admin.Role },
            instanceName = settings.InstanceName,
            defaultLocale = settings.DefaultLocale,
            registrationMode = settings.RegistrationMode,
            networkMode = settings.NetworkMode
        });
    }

    private static string? ValidateRequest(SetupInitializeRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.AdminEmail) || !req.AdminEmail.Contains('@'))
            return "A valid admin email is required.";
        if (string.IsNullOrWhiteSpace(req.AdminPassword) || !IsStrongPassword(req.AdminPassword))
            return "Admin password must be at least 12 characters and include uppercase, lowercase, and a number or symbol.";
        return null;
    }

    private static bool IsStrongPassword(string password)
    {
        if (password.Length < 12) return false;
        bool hasUpper = false, hasLower = false, hasDigitOrSymbol = false;
        foreach (var ch in password)
        {
            if (char.IsUpper(ch)) hasUpper = true;
            else if (char.IsLower(ch)) hasLower = true;
            else if (char.IsDigit(ch) || char.IsSymbol(ch) || char.IsPunctuation(ch)) hasDigitOrSymbol = true;
        }
        return hasUpper && hasLower && hasDigitOrSymbol;
    }
}
