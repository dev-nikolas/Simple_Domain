using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Domain;

namespace ControlPlane.Infrastructure;

public sealed class HmacTokenService : ITokenService
{
    private byte[] _secret;
    private readonly object _lock = new();

    public HmacTokenService(string secret)
    {
        if (string.IsNullOrWhiteSpace(secret))
            throw new ArgumentException("JWT signing secret cannot be empty.", nameof(secret));
        _secret = Encoding.UTF8.GetBytes(secret);
    }

    public void UpdateSecret(string newSecret)
    {
        if (string.IsNullOrWhiteSpace(newSecret))
            return;

        lock (_lock)
        {
            _secret = Encoding.UTF8.GetBytes(newSecret);
        }
    }

    private byte[] GetSecretCopy()
    {
        lock (_lock)
        {
            return _secret;
        }
    }

    public string CreateToken(User user)
    {
        var ttlHours = string.Equals(user.Role, "admin", StringComparison.OrdinalIgnoreCase) ? 4 : 12;
        var payload = JsonSerializer.Serialize(new
        {
            sub = user.Id,
            email = user.Email,
            role = user.Role,
            ver = user.TokenVersion,
            exp = DateTimeOffset.UtcNow.AddHours(ttlHours).ToUnixTimeSeconds()
        });
        var payloadB64 = Base64UrlEncode(Encoding.UTF8.GetBytes(payload));
        using var hmac = new HMACSHA256(GetSecretCopy());
        var sigB64 = Base64UrlEncode(hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64)));
        return $"{payloadB64}.{sigB64}";
    }

    public TokenClaims? ValidateToken(string token)
    {
        if (string.IsNullOrWhiteSpace(token)) return null;
        var parts = token.Split('.');
        if (parts.Length != 2) return null;

        try
        {
            using var hmac = new HMACSHA256(GetSecretCopy());
            var expectedSig = hmac.ComputeHash(Encoding.UTF8.GetBytes(parts[0]));
            var actualSig = Base64UrlDecode(parts[1]);
            if (!CryptographicOperations.FixedTimeEquals(expectedSig, actualSig))
                return null;

            var payloadJson = Encoding.UTF8.GetString(Base64UrlDecode(parts[0]));
            using var doc = JsonDocument.Parse(payloadJson);
            var root = doc.RootElement;
            if (root.TryGetProperty("exp", out var expEl) && expEl.GetInt64() < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                return null;

            var userId = root.GetProperty("sub").GetString();
            if (string.IsNullOrEmpty(userId)) return null;

            var ver = 1;
            if (root.TryGetProperty("ver", out var verEl) &&
                verEl.ValueKind == JsonValueKind.Number &&
                verEl.TryGetInt32(out var parsedVer))
            {
                ver = parsedVer;
            }

            return new TokenClaims(userId, ver);
        }
        catch
        {
            return null;
        }
    }

    public string? ValidateTokenAndGetUserId(string token) => ValidateToken(token)?.UserId;

    private static string Base64UrlEncode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var s = input.Replace('-', '+').Replace('_', '/');
        switch (s.Length % 4)
        {
            case 2: s += "=="; break;
            case 3: s += "="; break;
        }
        return Convert.FromBase64String(s);
    }
}
