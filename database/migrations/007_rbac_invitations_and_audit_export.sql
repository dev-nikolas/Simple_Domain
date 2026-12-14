-- ============================================================================
-- Migración 007: RBAC Granular, Invitaciones Empresariales y Visor de Auditoría
-- Idempotente y segura para ejecución repetida sin pérdida de datos.
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_rbac_policies (
    user_id        TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    allowed_models JSONB NOT NULL DEFAULT '["*"]'::jsonb,
    allow_read     BOOLEAN NOT NULL DEFAULT TRUE,
    allow_write    BOOLEAN NOT NULL DEFAULT FALSE,
    allow_shell    BOOLEAN NOT NULL DEFAULT FALSE,
    allow_network  BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_invitations (
    id           UUID PRIMARY KEY,
    email        TEXT NOT NULL,
    role         TEXT NOT NULL DEFAULT 'user',
    token_hash   TEXT NOT NULL UNIQUE,
    cloud_access BOOLEAN NOT NULL DEFAULT FALSE,
    token_limit  BIGINT NULL,
    invited_by   TEXT NOT NULL,
    expires_at   TIMESTAMPTZ NOT NULL,
    used_at      TIMESTAMPTZ NULL,
    revoked_at   TIMESTAMPTZ NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_invitations_email ON user_invitations (email);
CREATE INDEX IF NOT EXISTS idx_user_invitations_token_hash ON user_invitations (token_hash);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_ts ON audit_logs (actor_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_ts ON audit_logs (action, timestamp DESC);
