using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresInstanceSettingsRepository : IInstanceSettingsRepository
{
    private const long SetupAdvisoryLockKey = 51001;
    private readonly NpgsqlDataSource _dataSource;

    public PostgresInstanceSettingsRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public InstanceSettings Get()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT initialized, instance_name, default_locale, allowed_origins,
                   registration_mode, network_mode, crypto_key_version,
                   jwt_secret_enc, doc_signing_secret_enc, updated_at
            FROM instance_settings
            WHERE id = 1
            """, conn);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read())
            return new InstanceSettings();

        return new InstanceSettings
        {
            Initialized = reader.GetBoolean(0),
            InstanceName = reader.GetString(1),
            DefaultLocale = reader.GetString(2),
            AllowedOrigins = reader.GetString(3),
            RegistrationMode = reader.GetString(4),
            NetworkMode = reader.GetString(5),
            CryptoKeyVersion = reader.GetString(6),
            JwtSecretEnc = reader.GetString(7),
            DocSigningSecretEnc = reader.GetString(8),
            UpdatedAt = reader.GetFieldValue<DateTimeOffset>(9)
        };
    }

    public long GetUserCount()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("SELECT COUNT(*)::BIGINT FROM users", conn);
        return (long)(cmd.ExecuteScalar() ?? 0L);
    }

    public bool InitializeAtomic(User rootAdmin, InstanceSettings settings, AuditEntry auditEntry)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        using (var lockCmd = new NpgsqlCommand("SELECT pg_advisory_xact_lock(@lockKey)", conn, tx))
        {
            lockCmd.Parameters.AddWithValue("lockKey", SetupAdvisoryLockKey);
            lockCmd.ExecuteNonQuery();
        }

        if (IsAlreadyInitialized(conn, tx))
        {
            tx.Rollback();
            return false;
        }

        InsertRootAdmin(conn, tx, rootAdmin);
        UpsertSettings(conn, tx, settings);
        InsertAudit(conn, tx, auditEntry);

        tx.Commit();
        return true;
    }

    private static bool IsAlreadyInitialized(NpgsqlConnection conn, NpgsqlTransaction tx)
    {
        using var userCmd = new NpgsqlCommand("SELECT COUNT(*)::BIGINT FROM users", conn, tx);
        var userCount = (long)(userCmd.ExecuteScalar() ?? 0L);
        if (userCount > 0) return true;

        using var cfgCmd = new NpgsqlCommand("SELECT initialized FROM instance_settings WHERE id = 1", conn, tx);
        var initObj = cfgCmd.ExecuteScalar();
        return initObj is true;
    }

    private static void InsertRootAdmin(NpgsqlConnection conn, NpgsqlTransaction tx, User admin)
    {
        using var cmd = new NpgsqlCommand("""
            INSERT INTO users (
                id, email, name, password_hash, role, cloud_access, token_limit,
                active_account, must_change_password, token_version, language,
                avatar_url, email_verified, created_at
            )
            VALUES (
                @id, @email, @name, @passwordHash, @role, @cloudAccess, @tokenLimit,
                @activeAccount, @mustChange, @tokenVersion, @language,
                @avatarUrl, @emailVerified, @createdAt
            )
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", admin.Id);
        cmd.Parameters.AddWithValue("email", admin.Email);
        cmd.Parameters.AddWithValue("name", admin.Name);
        cmd.Parameters.AddWithValue("passwordHash", admin.PasswordHash);
        cmd.Parameters.AddWithValue("role", admin.Role);
        cmd.Parameters.AddWithValue("cloudAccess", admin.CloudAccess);
        cmd.Parameters.AddWithValue("tokenLimit", (object?)admin.TokenLimit ?? DBNull.Value);
        cmd.Parameters.AddWithValue("activeAccount", admin.ActiveAccount);
        cmd.Parameters.AddWithValue("mustChange", admin.MustChangePassword);
        cmd.Parameters.AddWithValue("tokenVersion", admin.TokenVersion);
        cmd.Parameters.AddWithValue("language", admin.Language);
        cmd.Parameters.AddWithValue("avatarUrl", admin.AvatarUrl);
        cmd.Parameters.AddWithValue("emailVerified", admin.EmailVerified);
        cmd.Parameters.AddWithValue("createdAt", admin.CreatedAt);
        cmd.ExecuteNonQuery();
    }

    private static void UpsertSettings(NpgsqlConnection conn, NpgsqlTransaction tx, InstanceSettings settings)
    {
        using var cmd = new NpgsqlCommand("""
            INSERT INTO instance_settings (
                id, initialized, instance_name, default_locale, allowed_origins,
                registration_mode, network_mode, crypto_key_version,
                jwt_secret_enc, doc_signing_secret_enc, updated_at
            )
            VALUES (1, TRUE, @name, @locale, @origins, @regMode, @netMode, @keyVer, @jwtEnc, @docEnc, NOW())
            ON CONFLICT (id) DO UPDATE SET
                initialized = TRUE,
                instance_name = EXCLUDED.instance_name,
                default_locale = EXCLUDED.default_locale,
                allowed_origins = EXCLUDED.allowed_origins,
                registration_mode = EXCLUDED.registration_mode,
                network_mode = EXCLUDED.network_mode,
                crypto_key_version = EXCLUDED.crypto_key_version,
                jwt_secret_enc = EXCLUDED.jwt_secret_enc,
                doc_signing_secret_enc = EXCLUDED.doc_signing_secret_enc,
                updated_at = NOW()
            """, conn, tx);
        cmd.Parameters.AddWithValue("name", settings.InstanceName);
        cmd.Parameters.AddWithValue("locale", settings.DefaultLocale);
        cmd.Parameters.AddWithValue("origins", settings.AllowedOrigins);
        cmd.Parameters.AddWithValue("regMode", settings.RegistrationMode);
        cmd.Parameters.AddWithValue("netMode", settings.NetworkMode);
        cmd.Parameters.AddWithValue("keyVer", settings.CryptoKeyVersion);
        cmd.Parameters.AddWithValue("jwtEnc", settings.JwtSecretEnc);
        cmd.Parameters.AddWithValue("docEnc", settings.DocSigningSecretEnc);
        cmd.ExecuteNonQuery();
    }

    private static void InsertAudit(NpgsqlConnection conn, NpgsqlTransaction tx, AuditEntry entry)
    {
        using var cmd = new NpgsqlCommand("""
            INSERT INTO audit_logs (id, timestamp, action, actor_id, target_id, ip_address, success, detail)
            VALUES (@id, @ts, @action, @actorId, @targetId, @ip, @success, @detail)
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", entry.Id);
        cmd.Parameters.AddWithValue("ts", entry.Timestamp);
        cmd.Parameters.AddWithValue("action", entry.Action);
        cmd.Parameters.AddWithValue("actorId", entry.ActorId);
        cmd.Parameters.AddWithValue("targetId", (object?)entry.TargetId ?? DBNull.Value);
        cmd.Parameters.AddWithValue("ip", (object?)entry.IpAddress ?? DBNull.Value);
        cmd.Parameters.AddWithValue("success", entry.Success);
        cmd.Parameters.AddWithValue("detail", (object?)entry.Detail ?? DBNull.Value);
        cmd.ExecuteNonQuery();
    }
}
