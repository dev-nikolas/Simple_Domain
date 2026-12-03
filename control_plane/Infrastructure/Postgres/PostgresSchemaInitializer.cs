using System.Security.Cryptography;
using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public static class PostgresSchemaInitializer
{
    public static void Initialize(NpgsqlDataSource dataSource, IPasswordHasher hasher)
    {
        EnsureSchema(dataSource);
        SeedDefaultUsers(dataSource, hasher);
    }

    private static void EnsureSchema(NpgsqlDataSource dataSource)
    {
        using var conn = dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                plan TEXT NOT NULL DEFAULT 'none',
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

            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint
                    WHERE conname = 'users_plan_check' AND conrelid = 'users'::regclass
                ) THEN
                    ALTER TABLE users
                        ADD CONSTRAINT users_plan_check
                        CHECK (plan IN ('none', 'free', 'pro', 'enterprise'));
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
                allowed_plans JSONB NOT NULL DEFAULT '["pro","enterprise"]'::jsonb,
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
                plan_id TEXT NOT NULL DEFAULT 'none',
                status TEXT NOT NULL DEFAULT 'inactive',
                period_start TIMESTAMPTZ NOT NULL,
                period_end TIMESTAMPTZ NOT NULL,
                tokens_used BIGINT NOT NULL DEFAULT 0,
                custom_quota_limit BIGINT NULL
            );

            CREATE TABLE IF NOT EXISTS webhook_events (
                event_id TEXT PRIMARY KEY,
                processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
            """, conn);
        cmd.ExecuteNonQuery();
    }

    private static void SeedDefaultUsers(NpgsqlDataSource dataSource, IPasswordHasher hasher)
    {
        var usersRepo = new PostgresUserRepository(dataSource);
        var existingUsers = usersRepo.GetAll();
        if (existingUsers.Any(u => u.Role == "admin")) return;

        var envPwd = Environment.GetEnvironmentVariable("ADMIN_BOOTSTRAP_PASSWORD");
        var mustChange = string.IsNullOrWhiteSpace(envPwd);
        var bootstrapPwd = mustChange
            ? GenerateRandomPassword(20)
            : envPwd!;

        var now = DateTimeOffset.UtcNow;
        existingUsers.Add(new User
        {
            Id = "usr_admin_001",
            Email = "admin",
            Name = "Administrador",
            PasswordHash = hasher.Hash(bootstrapPwd),
            Role = "admin",
            Plan = "enterprise",
            ActiveAccount = true,
            MustChangePassword = mustChange,
            CreatedAt = now
        });

        usersRepo.SaveAll(existingUsers);

        if (mustChange)
        {
            Console.WriteLine($"[BOOTSTRAP] Created initial admin 'admin' with one-time password: {bootstrapPwd}");
        }
        else
        {
            Console.WriteLine("[BOOTSTRAP] Created initial admin 'admin' using ADMIN_BOOTSTRAP_PASSWORD.");
        }
    }

    private static string GenerateRandomPassword(int length)
    {
        const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_";
        return RandomNumberGenerator.GetString(alphabet, length);
    }
}
