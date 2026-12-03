using System.Security.Cryptography;
using System.Text;

namespace ControlPlane.Infrastructure.Security;

public sealed class AesGcmEncryptionService
{
    private const string Prefix = "enc:v1:";
    private const int NonceSize = 12;
    private const int TagSize = 16;

    private static readonly byte[] HkdfSalt = "relic-control-plane-aesgcm-salt-v1"u8.ToArray();
    private static readonly byte[] HkdfInfo = "relic-control-plane-aesgcm-key-v1"u8.ToArray();

    private readonly byte[] _key;

    public AesGcmEncryptionService(string masterSecret)
    {
        if (string.IsNullOrWhiteSpace(masterSecret))
            throw new ArgumentException("Master secret is required for AES-GCM key derivation.", nameof(masterSecret));

        _key = HKDF.DeriveKey(
            HashAlgorithmName.SHA256,
            Encoding.UTF8.GetBytes(masterSecret),
            outputLength: 32,
            salt: HkdfSalt,
            info: HkdfInfo);
    }

    public string Encrypt(string plaintext)
    {
        if (string.IsNullOrEmpty(plaintext))
            return plaintext;

        if (plaintext.StartsWith(Prefix, StringComparison.Ordinal))
            return plaintext;

        byte[] plainBytes = Encoding.UTF8.GetBytes(plaintext);
        byte[] nonce = RandomNumberGenerator.GetBytes(NonceSize);
        byte[] tag = new byte[TagSize];
        byte[] cipherBytes = new byte[plainBytes.Length];

        using var aes = new AesGcm(_key, TagSize);
        aes.Encrypt(nonce, plainBytes, cipherBytes, tag);

        return $"{Prefix}{Convert.ToBase64String(nonce)}:{Convert.ToBase64String(tag)}:{Convert.ToBase64String(cipherBytes)}";
    }

    public string Decrypt(string value)
    {
        if (string.IsNullOrEmpty(value) || !value.StartsWith(Prefix, StringComparison.Ordinal))
            return value;

        var payload = value[Prefix.Length..];
        var parts = payload.Split(':', 3);
        if (parts.Length != 3)
            return value;

        byte[] nonce = Convert.FromBase64String(parts[0]);
        byte[] tag = Convert.FromBase64String(parts[1]);
        byte[] cipherBytes = Convert.FromBase64String(parts[2]);
        byte[] plainBytes = new byte[cipherBytes.Length];

        using var aes = new AesGcm(_key, TagSize);
        aes.Decrypt(nonce, cipherBytes, tag, plainBytes);
        return Encoding.UTF8.GetString(plainBytes);
    }
}
