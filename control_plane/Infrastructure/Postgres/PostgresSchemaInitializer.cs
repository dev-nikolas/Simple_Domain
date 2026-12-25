using System.Security.Cryptography;
using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public static class PostgresSchemaInitializer
{
    private const long SchemaAdvisoryLockKey = 728391045L;

    public static void Initialize(NpgsqlDataSource dataSource, IPasswordHasher hasher)
    {
        using var conn = dataSource.OpenConnection();
        using (var lockCmd = new NpgsqlCommand($"SELECT pg_advisory_lock({SchemaAdvisoryLockKey});", conn))
        {
            lockCmd.ExecuteNonQuery();
        }

        try
        {
            EnsureSchema(conn);
            SeedDefaultUsers(dataSource, hasher);
        }
        finally
        {
            using var unlockCmd = new NpgsqlCommand($"SELECT pg_advisory_unlock({SchemaAdvisoryLockKey});", conn);
            unlockCmd.ExecuteNonQuery();
        }
    }

    private static readonly (string Version, string Description, string Sql)[] SchemaMigrations =
    [
        (
            "0001_core_schema",
            "Create core tables, indexes, and role constraints",
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'analyst', 'operator', 'user')),
                cloud_access BOOLEAN NOT NULL DEFAULT FALSE,
                token_limit BIGINT NULL,
                active_account BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                last_seen_at TIMESTAMPTZ NULL
            );

            ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'es';
            ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '';
            ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_token TEXT NULL;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS cloud_access BOOLEAN NOT NULL DEFAULT FALSE;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS token_limit BIGINT NULL;

            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'users'::regclass
                      AND conname = 'users_role_check'
                ) THEN
                    ALTER TABLE users DROP CONSTRAINT users_role_check;
                END IF;
                ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'analyst', 'operator', 'user'));
            END $$;

            CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users (LOWER(email));
            CREATE INDEX IF NOT EXISTS idx_users_lower_name ON users (LOWER(name));
            CREATE INDEX IF NOT EXISTS idx_users_email_verification_token ON users (email_verification_token) WHERE email_verification_token IS NOT NULL;

            -- Compatibilidad con bases existentes: conserva acceso cloud de quien tenía plan de pago.
            -- No modifica credenciales ni contraseñas.
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'users' AND column_name = 'plan'
                ) THEN
                    UPDATE users
                    SET cloud_access = TRUE
                    WHERE role <> 'admin'
                      AND cloud_access = FALSE
                      AND plan IN ('pro', 'enterprise');
                END IF;
            END $$;

            CREATE TABLE IF NOT EXISTS models_policy (
                id INTEGER PRIMARY KEY,
                enabled_models JSONB NOT NULL DEFAULT '[]'::jsonb,
                global_recommended JSONB NOT NULL DEFAULT '[]'::jsonb,
                recommended_by_user JSONB NOT NULL DEFAULT '{}'::jsonb,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS cloud_policies (
                id INTEGER PRIMARY KEY,
                allow_docker_compose BOOLEAN NOT NULL DEFAULT TRUE,
                allowed_remote_hosts JSONB NOT NULL DEFAULT '[]'::jsonb,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS usage_events (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                model_id TEXT NOT NULL,
                prompt_tokens BIGINT NOT NULL DEFAULT 0,
                completion_tokens BIGINT NOT NULL DEFAULT 0,
                latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
                tok_per_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
                timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_usage_events_user_ts ON usage_events (user_id, timestamp DESC);

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                action TEXT NOT NULL,
                actor_id TEXT NOT NULL,
                target_id TEXT NULL,
                ip_address TEXT NULL,
                success BOOLEAN NOT NULL,
                detail TEXT NULL
            );

            CREATE TABLE IF NOT EXISTS subscriptions (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL UNIQUE,
                period_start TIMESTAMPTZ NOT NULL,
                period_end TIMESTAMPTZ NOT NULL,
                tokens_used BIGINT NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS token_ledger (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                delta BIGINT NOT NULL,
                balance_before BIGINT NOT NULL,
                balance_after BIGINT NOT NULL,
                reason TEXT NOT NULL,
                actor_id TEXT NOT NULL,
                reference_id TEXT NOT NULL UNIQUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_token_ledger_user ON token_ledger (user_id, created_at DESC);

            CREATE TABLE IF NOT EXISTS user_configs (
                user_id TEXT PRIMARY KEY,
                enable_relic_agent BOOLEAN NOT NULL DEFAULT TRUE,
                system_prompt TEXT NOT NULL DEFAULT '',
                max_tokens INTEGER NOT NULL DEFAULT 1024,
                allowed_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            ALTER TABLE user_configs ADD COLUMN IF NOT EXISTS allowed_paths JSONB NOT NULL DEFAULT '[]'::jsonb;

            CREATE TABLE IF NOT EXISTS connectors_state (
                connector_id TEXT PRIMARY KEY,
                enabled BOOLEAN NOT NULL DEFAULT TRUE,
                updated_by TEXT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS skills (
                id TEXT PRIMARY KEY,
                owner_user_id TEXT NULL REFERENCES users(id) ON DELETE CASCADE,
                slug TEXT NOT NULL,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                instructions_md TEXT NOT NULL DEFAULT '',
                allowed_models JSONB NOT NULL DEFAULT '["*"]'::jsonb,
                is_default BOOLEAN NOT NULL DEFAULT FALSE,
                enabled BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE UNIQUE INDEX IF NOT EXISTS idx_skills_default_slug ON skills (slug) WHERE owner_user_id IS NULL;
            CREATE UNIQUE INDEX IF NOT EXISTS idx_skills_user_slug ON skills (owner_user_id, slug) WHERE owner_user_id IS NOT NULL;

            CREATE TABLE IF NOT EXISTS user_skill_overrides (
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
                enabled BOOLEAN NOT NULL DEFAULT TRUE,
                allowed_models JSONB NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (user_id, skill_id)
            );

            CREATE TABLE IF NOT EXISTS server_nodes (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                base_url TEXT NOT NULL DEFAULT '',
                region TEXT NOT NULL DEFAULT 'local',
                max_concurrency INTEGER NOT NULL DEFAULT 4,
                token_hash TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'offline',
                last_seen_at TIMESTAMPTZ NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_server_nodes_token_hash ON server_nodes (token_hash) WHERE token_hash <> '';

            CREATE TABLE IF NOT EXISTS instance_settings (
                id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
                initialized BOOLEAN NOT NULL DEFAULT FALSE,
                instance_name TEXT NOT NULL DEFAULT 'Simple Domain',
                default_locale TEXT NOT NULL DEFAULT 'es',
                allowed_origins TEXT NOT NULL DEFAULT '',
                registration_mode TEXT NOT NULL DEFAULT 'private',
                network_mode TEXT NOT NULL DEFAULT 'local_only',
                crypto_key_version TEXT NOT NULL DEFAULT 'v2',
                jwt_secret_enc TEXT NOT NULL DEFAULT '',
                doc_signing_secret_enc TEXT NOT NULL DEFAULT '',
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """
        ),
        (
            "0002_auth_keys_and_providers",
            "Create gateway keys, external credentials, cloud providers, and usage origin columns",
            """
            CREATE TABLE IF NOT EXISTS gateway_api_keys (
                id UUID PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                key_prefix VARCHAR(24) NOT NULL,
                key_hash TEXT NOT NULL,
                scope TEXT NOT NULL DEFAULT 'gateway:chat,models',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                last_used_at TIMESTAMPTZ NULL,
                revoked_at TIMESTAMPTZ NULL
            );
            CREATE INDEX IF NOT EXISTS idx_gateway_api_keys_user ON gateway_api_keys (user_id);
            CREATE INDEX IF NOT EXISTS idx_gateway_api_keys_prefix ON gateway_api_keys (key_prefix);

            CREATE TABLE IF NOT EXISTS external_credentials (
                id UUID PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                provider TEXT NOT NULL,
                label TEXT NOT NULL DEFAULT '',
                secret_enc TEXT NOT NULL,
                masked_hint VARCHAR(32) NOT NULL DEFAULT '••••',
                region TEXT NOT NULL DEFAULT '',
                endpoint TEXT NOT NULL DEFAULT '',
                deployment TEXT NOT NULL DEFAULT '',
                timeout_ms INTEGER NOT NULL DEFAULT 30000,
                token_limit BIGINT NULL,
                enabled BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_external_credentials_user ON external_credentials (user_id, provider);

            CREATE TABLE IF NOT EXISTS cloud_provider_configs (
                provider TEXT PRIMARY KEY,
                enabled BOOLEAN NOT NULL DEFAULT FALSE,
                secret_enc TEXT NOT NULL DEFAULT '',
                secondary_secret_enc TEXT NOT NULL DEFAULT '',
                masked_hint VARCHAR(32) NOT NULL DEFAULT '••••',
                region TEXT NOT NULL DEFAULT '',
                endpoint TEXT NOT NULL DEFAULT '',
                deployment TEXT NOT NULL DEFAULT '',
                timeout_ms INTEGER NOT NULL DEFAULT 30000,
                monthly_token_limit BIGINT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'local';
            ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'relic_local';
            CREATE INDEX IF NOT EXISTS idx_usage_events_origin_provider ON usage_events (origin, provider, timestamp DESC);
            """
        ),
        (
            "0003_rbac_invitations_audit_and_ledger",
            "Create RBAC policies, invitations, audit indexes, run ledger, and workspace policies",
            """
            CREATE TABLE IF NOT EXISTS user_rbac_policies (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                allowed_models JSONB NOT NULL DEFAULT '["*"]'::jsonb,
                allow_read BOOLEAN NOT NULL DEFAULT TRUE,
                allow_write BOOLEAN NOT NULL DEFAULT FALSE,
                allow_shell BOOLEAN NOT NULL DEFAULT FALSE,
                allow_network BOOLEAN NOT NULL DEFAULT FALSE,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS user_invitations (
                id UUID PRIMARY KEY,
                email TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                token_hash TEXT NOT NULL UNIQUE,
                cloud_access BOOLEAN NOT NULL DEFAULT FALSE,
                token_limit BIGINT NULL,
                invited_by TEXT NOT NULL,
                expires_at TIMESTAMPTZ NOT NULL,
                used_at TIMESTAMPTZ NULL,
                revoked_at TIMESTAMPTZ NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_user_invitations_email ON user_invitations (email);
            DROP INDEX IF EXISTS idx_user_invitations_token_hash;
            DROP INDEX IF EXISTS idx_audit_created;
            CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
            CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_ts ON audit_logs (actor_id, timestamp DESC);
            CREATE INDEX IF NOT EXISTS idx_audit_logs_action_ts ON audit_logs (action, timestamp DESC);

            CREATE TABLE IF NOT EXISTS run_ledger (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                action_type TEXT NOT NULL,
                target TEXT NOT NULL,
                diff_preview TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'pending_approval',
                rollback_available BOOLEAN NOT NULL DEFAULT FALSE,
                rollback_ref TEXT NOT NULL DEFAULT '',
                approved_by TEXT NULL,
                rejection_reason TEXT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_run_ledger_user_ts ON run_ledger (user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_run_ledger_status_ts ON run_ledger (status, created_at DESC);

            CREATE TABLE IF NOT EXISTS workspace_policies (
                id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
                allowed_roots JSONB NOT NULL DEFAULT '[]'::jsonb,
                blocked_patterns JSONB NOT NULL DEFAULT '[]'::jsonb,
                require_worktree_for_code BOOLEAN NOT NULL DEFAULT TRUE,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """
        ),
    ];

    private static void EnsureSchema(NpgsqlConnection conn)
    {
        using (var tableCmd = new NpgsqlCommand("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                description TEXT NOT NULL,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """, conn))
        {
            tableCmd.ExecuteNonQuery();
        }

        var applied = new HashSet<string>(StringComparer.Ordinal);
        using (var selectCmd = new NpgsqlCommand("SELECT version FROM schema_migrations;", conn))
        using (var reader = selectCmd.ExecuteReader())
        {
            while (reader.Read())
            {
                applied.Add(reader.GetString(0));
            }
        }

        foreach (var (version, description, sql) in SchemaMigrations)
        {
            if (applied.Contains(version))
            {
                continue;
            }

            using var tx = conn.BeginTransaction();
            using (var migCmd = new NpgsqlCommand(sql, conn, tx))
            {
                migCmd.ExecuteNonQuery();
            }
            using (var recordCmd = new NpgsqlCommand(
                "INSERT INTO schema_migrations (version, description) VALUES (@version, @description);",
                conn,
                tx))
            {
                recordCmd.Parameters.AddWithValue("version", version);
                recordCmd.Parameters.AddWithValue("description", description);
                recordCmd.ExecuteNonQuery();
            }
            tx.Commit();
        }
    }

    private static void SeedDefaultUsers(NpgsqlDataSource dataSource, IPasswordHasher hasher)
    {
        if (string.Equals(Environment.GetEnvironmentVariable("SKIP_DEFAULT_ADMIN_SEED"), "true", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(Environment.GetEnvironmentVariable("FIRST_RUN_SETUP"), "true", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var usersRepo = new PostgresUserRepository(dataSource);
        var existingUsers = usersRepo.GetAll();
        // Nunca recrear ni modificar usuarios existentes: conserva credenciales.
        if (existingUsers.Any(u => string.Equals(u.Role, "admin", StringComparison.OrdinalIgnoreCase))) return;

        var adminEmail = existingUsers.Any(u => string.Equals(u.Email, "admin", StringComparison.OrdinalIgnoreCase))
            ? "admin@local"
            : "admin";

        var envPwd = Environment.GetEnvironmentVariable("ADMIN_BOOTSTRAP_PASSWORD");
        var mustChange = string.IsNullOrWhiteSpace(envPwd);
        var bootstrapPwd = mustChange
            ? GenerateRandomPassword(20)
            : envPwd!;

        var admin = new User
        {
            Id = $"usr_admin_{Guid.NewGuid():N}"[..16],
            Email = adminEmail,
            Name = "Administrador",
            PasswordHash = hasher.Hash(bootstrapPwd),
            Role = "admin",
            CloudAccess = true,
            TokenLimit = null,
            ActiveAccount = true,
            MustChangePassword = mustChange,
            CreatedAt = DateTimeOffset.UtcNow
        };

        usersRepo.Create(admin);

        if (mustChange)
        {
            var passwordFile = Environment.GetEnvironmentVariable("ADMIN_BOOTSTRAP_PASSWORD_FILE");
            if (string.IsNullOrWhiteSpace(passwordFile))
            {
                passwordFile = Path.Combine(Path.GetTempPath(), "relic_admin_bootstrap.pwd");
            }
            File.WriteAllText(passwordFile, bootstrapPwd + Environment.NewLine);
            if (!OperatingSystem.IsWindows())
            {
                File.SetUnixFileMode(passwordFile, UnixFileMode.UserRead | UnixFileMode.UserWrite);
            }
            Console.WriteLine($"[BOOTSTRAP] Created initial admin '{adminEmail}'. One-time password saved with mode 0600 to: {passwordFile}");
        }
        else
        {
            Console.WriteLine($"[BOOTSTRAP] Created initial admin '{adminEmail}' using ADMIN_BOOTSTRAP_PASSWORD.");
        }
    }

    private static string GenerateRandomPassword(int length)
    {
        const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_";
        return RandomNumberGenerator.GetString(alphabet, length);
    }
}
