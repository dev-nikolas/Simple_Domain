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

            CREATE TABLE IF NOT EXISTS user_configs (
                user_id TEXT PRIMARY KEY,
                enable_relic_agent BOOLEAN NOT NULL DEFAULT TRUE,
                system_prompt TEXT NOT NULL DEFAULT '',
                max_tokens INTEGER NOT NULL DEFAULT 1024,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
        if (usersRepo.GetAll().Count > 0) return;

        var now = DateTimeOffset.UtcNow;
        usersRepo.SaveAll(new List<User>
        {
            new() { Id = "usr_admin_001", Email = "admin", Name = "admin", PasswordHash = hasher.Hash("admin"), Role = "admin", Plan = "enterprise", ActiveAccount = true, CreatedAt = now },
            new() { Id = "usr_usuario_001", Email = "usuario", Name = "usuario", PasswordHash = hasher.Hash("usuario"), Role = "user", Plan = "pro", ActiveAccount = true, CreatedAt = now },
            new() { Id = "usr_analista_001", Email = "analista", Name = "analista", PasswordHash = hasher.Hash("analista"), Role = "analyst", Plan = "pro", ActiveAccount = true, CreatedAt = now }
        });
    }
}
