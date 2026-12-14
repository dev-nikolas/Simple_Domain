using System.Security.Cryptography;
using System.Text;

namespace ControlPlane.Infrastructure.Security;

public sealed class AesGcmEncryptionService
{
    private const string PrefixV1 = "enc:v1:";
    private const string PrefixV2 = "enc:v2:";
    private const int NonceSize = 12;
    private const int TagSize = 16;

    private static readonly byte[] HkdfSaltV1 = "relic-control-plane-aesgcm-salt-v1"u8.ToArray();
    private static readonly byte[] HkdfInfoV1 = "relic-control-plane-aesgcm-key-v1"u8.ToArray();
    private static readonly byte[] HkdfSaltV2 = "relic-control-plane-aesgcm-salt-v2"u8.ToArray();
    private static readonly byte[] HkdfInfoV2 = "relic-control-plane-aesgcm-key-v2"u8.ToArray();

    private readonly byte[] _v1Key;
    private readonly byte[] _v2Key;

    public AesGcmEncryptionService(string v1MasterSecret, string? v2MasterSecret = null)
    {
        if (string.IsNullOrWhiteSpace(v1MasterSecret))
            throw new ArgumentException("Master secret is required for AES-GCM key derivation.", nameof(v1MasterSecret));

        _v1Key = HKDF.DeriveKey(
            HashAlgorithmName.SHA256,
            Encoding.UTF8.GetBytes(v1MasterSecret),
            outputLength: 32,
            salt: HkdfSaltV1,
            info: HkdfInfoV1);

        var activeV2Secret = string.IsNullOrWhiteSpace(v2MasterSecret) ? v1MasterSecret : v2MasterSecret;
        _v2Key = HKDF.DeriveKey(
            HashAlgorithmName.SHA256,
            Encoding.UTF8.GetBytes(activeV2Secret),
            outputLength: 32,
            salt: HkdfSaltV2,
            info: HkdfInfoV2);
    }

    public static string GenerateRandomSecretBase64Url(int byteLength = 32)
    {
        var bytes = RandomNumberGenerator.GetBytes(byteLength);
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    public string Encrypt(string plaintext)
    {
        if (string.IsNullOrEmpty(plaintext))
            return plaintext;

        if (plaintext.StartsWith(PrefixV1, StringComparison.Ordinal) ||
            plaintext.StartsWith(PrefixV2, StringComparison.Ordinal))
            return plaintext;

        byte[] plainBytes = Encoding.UTF8.GetBytes(plaintext);
        byte[] nonce = RandomNumberGenerator.GetBytes(NonceSize);
        byte[] tag = new byte[TagSize];
        byte[] cipherBytes = new byte[plainBytes.Length];

        using var aes = new AesGcm(_v2Key, TagSize);
        aes.Encrypt(nonce, plainBytes, cipherBytes, tag);

        return $"{PrefixV2}{Convert.ToBase64String(nonce)}:{Convert.ToBase64String(tag)}:{Convert.ToBase64String(cipherBytes)}";
    }

    public string Decrypt(string value)
    {
        if (string.IsNullOrEmpty(value))
            return value;

        if (value.StartsWith(PrefixV2, StringComparison.Ordinal))
            return DecryptWithKey(value[PrefixV2.Length..], _v2Key, value);

        if (value.StartsWith(PrefixV1, StringComparison.Ordinal))
            return DecryptWithKey(value[PrefixV1.Length..], _v1Key, value);

        return value;
    }

    private static string DecryptWithKey(string payload, byte[] key, string originalValue)
    {
        var parts = payload.Split(':', 3);
        if (parts.Length != 3)
            return originalValue;

        byte[] nonce = Convert.FromBase64String(parts[0]);
        byte[] tag = Convert.FromBase64String(parts[1]);
        byte[] cipherBytes = Convert.FromBase64String(parts[2]);
        byte[] plainBytes = new byte[cipherBytes.Length];

        using var aes = new AesGcm(key, TagSize);
        aes.Decrypt(nonce, cipherBytes, tag, plainBytes);
        return Encoding.UTF8.GetString(plainBytes);
    }
}
