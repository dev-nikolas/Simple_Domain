-- ============================================================================
-- Simple_Domain — Esquema PostgreSQL 16 (Alineado con ControlPlane C#)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Tablas principales
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id             TEXT PRIMARY KEY,
    email          TEXT NOT NULL UNIQUE,
    name           TEXT NOT NULL DEFAULT '',
    password_hash  TEXT NOT NULL,
    role           TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'analyst', 'operator', 'user')),
    cloud_access             BOOLEAN NOT NULL DEFAULT FALSE,
    token_limit              BIGINT NULL CHECK (token_limit IS NULL OR token_limit >= 0),
    active_account           BOOLEAN NOT NULL DEFAULT FALSE,
    must_change_password     BOOLEAN NOT NULL DEFAULT FALSE,
    token_version            INT NOT NULL DEFAULT 1,
    language                 TEXT NOT NULL DEFAULT 'es',
    avatar_url               TEXT NOT NULL DEFAULT '',
    email_verified           BOOLEAN NOT NULL DEFAULT FALSE,
    email_verification_token TEXT NULL,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at             TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_users_active_email
    ON users (email)
    WHERE active_account = TRUE;
CREATE INDEX IF NOT EXISTS idx_users_lower_email
    ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_lower_name
    ON users (LOWER(name));
CREATE INDEX IF NOT EXISTS idx_users_email_verification_token
    ON users (email_verification_token)
    WHERE email_verification_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_configs (
    user_id            TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    enable_relic_agent BOOLEAN NOT NULL DEFAULT TRUE,
    system_prompt      TEXT NOT NULL DEFAULT '',
    max_tokens         INTEGER NOT NULL DEFAULT 1024 CHECK (max_tokens BETWEEN 64 AND 32768),
    allowed_paths      JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS models_policy (
    id                  INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    enabled_models      JSONB NOT NULL DEFAULT '[]'::jsonb,
    global_recommended  JSONB NOT NULL DEFAULT '[]'::jsonb,
    recommended_by_user JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_models_policy_enabled_gin
    ON models_policy USING GIN (enabled_models);

CREATE TABLE IF NOT EXISTS usage_events (
    id                TEXT PRIMARY KEY,
    user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    model_id          TEXT NOT NULL,
    prompt_tokens     BIGINT NOT NULL DEFAULT 0,
    completion_tokens BIGINT NOT NULL DEFAULT 0,
    latency_ms        DOUBLE PRECISION NOT NULL DEFAULT 0,
    tok_per_sec       DOUBLE PRECISION NOT NULL DEFAULT 0,
    timestamp         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_usage_events_ts_brin
    ON usage_events USING BRIN (timestamp);
CREATE INDEX IF NOT EXISTS idx_usage_events_user_ts
    ON usage_events (user_id, timestamp DESC)
    INCLUDE (prompt_tokens, completion_tokens, latency_ms, tok_per_sec);
CREATE INDEX IF NOT EXISTS idx_usage_model
    ON usage_events (model_id);

CREATE TABLE IF NOT EXISTS subscriptions (
    id                 TEXT PRIMARY KEY,
    user_id            TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    period_start       TIMESTAMPTZ NOT NULL,
    period_end         TIMESTAMPTZ NOT NULL,
    tokens_used        BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS token_ledger (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    delta          BIGINT NOT NULL,
    balance_before BIGINT NOT NULL,
    balance_after  BIGINT NOT NULL,
    reason         TEXT NOT NULL,
    actor_id       TEXT NOT NULL,
    reference_id   TEXT NOT NULL UNIQUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_token_ledger_user
    ON token_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_sessions (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL DEFAULT 'Nuevo chat',
    model_id   TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_updated
    ON chat_sessions (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
    id         BIGSERIAL PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role       TEXT NOT NULL CHECK (role IN ('system', 'user', 'assistant', 'tool')),
    content    TEXT NOT NULL,
    tokens     INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_session
    ON chat_messages (session_id, id ASC);

CREATE TABLE IF NOT EXISTS audit_logs (
    id         TEXT PRIMARY KEY,
    timestamp  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    action     TEXT NOT NULL,
    actor_id   TEXT NOT NULL,
    target_id  TEXT NULL,
    ip_address TEXT NULL,
    success    BOOLEAN NOT NULL,
    detail     TEXT NULL
);

CREATE TABLE IF NOT EXISTS server_nodes (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('control_plane', 'gateway', 'engine', 'worker')),
    base_url        TEXT NOT NULL DEFAULT '',
    region          TEXT NOT NULL DEFAULT 'local',
    max_concurrency INTEGER NOT NULL DEFAULT 4,
    token_hash      TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL DEFAULT 'offline',
    last_seen_at    TIMESTAMPTZ NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_server_nodes_online
    ON server_nodes (status)
    WHERE status = 'online';
CREATE INDEX IF NOT EXISTS idx_server_nodes_token_hash
    ON server_nodes (token_hash)
    WHERE token_hash <> '';

CREATE TABLE IF NOT EXISTS connectors_state (
    connector_id TEXT PRIMARY KEY,
    enabled      BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by   TEXT NULL,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS skills (
    id              TEXT PRIMARY KEY,
    owner_user_id   TEXT NULL REFERENCES users(id) ON DELETE CASCADE,
    slug            TEXT NOT NULL,
    name            TEXT NOT NULL,
    description     TEXT NOT NULL DEFAULT '',
    instructions_md TEXT NOT NULL DEFAULT '',
    allowed_models  JSONB NOT NULL DEFAULT '["*"]'::jsonb,
    is_default      BOOLEAN NOT NULL DEFAULT FALSE,
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_skills_default_slug
    ON skills (slug)
    WHERE owner_user_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_skills_user_slug
    ON skills (owner_user_id, slug)
    WHERE owner_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_skill_overrides (
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_id       TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    enabled        BOOLEAN NOT NULL DEFAULT TRUE,
    allowed_models JSONB NULL,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, skill_id)
);

CREATE TABLE IF NOT EXISTS instance_settings (
    id                      INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    initialized             BOOLEAN NOT NULL DEFAULT FALSE,
    instance_name           TEXT NOT NULL DEFAULT 'Simple Domain',
    default_locale          TEXT NOT NULL DEFAULT 'es',
    allowed_origins         TEXT NOT NULL DEFAULT '',
    registration_mode       TEXT NOT NULL DEFAULT 'private',
    network_mode            TEXT NOT NULL DEFAULT 'local_only',
    crypto_key_version      TEXT NOT NULL DEFAULT 'v2',
    jwt_secret_enc          TEXT NOT NULL DEFAULT '',
    doc_signing_secret_enc  TEXT NOT NULL DEFAULT '',
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gateway_api_keys (
    id           UUID PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    key_prefix   VARCHAR(24) NOT NULL,
    key_hash     TEXT NOT NULL,
    scope        TEXT NOT NULL DEFAULT 'gateway:chat,models',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ NULL,
    revoked_at   TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_gateway_api_keys_user ON gateway_api_keys (user_id);
CREATE INDEX IF NOT EXISTS idx_gateway_api_keys_prefix ON gateway_api_keys (key_prefix);

CREATE TABLE IF NOT EXISTS external_credentials (
    id           UUID PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider     TEXT NOT NULL,
    label        TEXT NOT NULL DEFAULT '',
    secret_enc   TEXT NOT NULL,
    masked_hint  VARCHAR(32) NOT NULL DEFAULT '••••',
    region       TEXT NOT NULL DEFAULT '',
    endpoint     TEXT NOT NULL DEFAULT '',
    deployment   TEXT NOT NULL DEFAULT '',
    timeout_ms   INTEGER NOT NULL DEFAULT 30000,
    token_limit  BIGINT NULL,
    enabled      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_external_credentials_user ON external_credentials (user_id, provider);

CREATE TABLE IF NOT EXISTS cloud_provider_configs (
    provider             TEXT PRIMARY KEY,
    enabled              BOOLEAN NOT NULL DEFAULT FALSE,
    secret_enc           TEXT NOT NULL DEFAULT '',
    secondary_secret_enc TEXT NOT NULL DEFAULT '',
    masked_hint          VARCHAR(32) NOT NULL DEFAULT '••••',
    region               TEXT NOT NULL DEFAULT '',
    endpoint             TEXT NOT NULL DEFAULT '',
    deployment           TEXT NOT NULL DEFAULT '',
    timeout_ms           INTEGER NOT NULL DEFAULT 30000,
    monthly_token_limit  BIGINT NULL,
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'local';
ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'relic_local';
CREATE INDEX IF NOT EXISTS idx_usage_events_origin_provider ON usage_events (origin, provider, timestamp DESC);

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
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_ts ON audit_logs (actor_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_ts ON audit_logs (action, timestamp DESC);

CREATE TABLE IF NOT EXISTS run_ledger (
    id                 TEXT PRIMARY KEY,
    user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action_type        TEXT NOT NULL,
    target             TEXT NOT NULL,
    diff_preview       TEXT NOT NULL DEFAULT '',
    status             TEXT NOT NULL DEFAULT 'pending_approval',
    rollback_available BOOLEAN NOT NULL DEFAULT FALSE,
    rollback_ref       TEXT NOT NULL DEFAULT '',
    approved_by        TEXT NULL,
    rejection_reason   TEXT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_run_ledger_user_ts ON run_ledger (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_run_ledger_status_ts ON run_ledger (status, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_policies (
    id                        INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    allowed_roots             JSONB NOT NULL DEFAULT '[]'::jsonb,
    blocked_patterns          JSONB NOT NULL DEFAULT '[]'::jsonb,
    require_worktree_for_code BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- Triggers para actualización automática de updated_at
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_user_configs_touch_updated_at
    BEFORE UPDATE ON user_configs
    FOR EACH ROW
    EXECUTE FUNCTION fn_touch_updated_at();

CREATE OR REPLACE TRIGGER trg_models_policy_touch_updated_at
    BEFORE UPDATE ON models_policy
    FOR EACH ROW
    EXECUTE FUNCTION fn_touch_updated_at();

CREATE OR REPLACE TRIGGER trg_chat_sessions_touch_updated_at
    BEFORE UPDATE ON chat_sessions
    FOR EACH ROW
    EXECUTE FUNCTION fn_touch_updated_at();

-- ----------------------------------------------------------------------------
-- Vistas de resumen
-- ----------------------------------------------------------------------------

CREATE OR REPLACE VIEW v_user_usage_summary AS
SELECT
    u.id AS user_id,
    u.email,
    u.role,
    u.cloud_access,
    u.token_limit,
    COUNT(ue.id)::BIGINT AS total_requests,
    COALESCE(SUM(ue.prompt_tokens), 0)::BIGINT AS prompt_tokens,
    COALESCE(SUM(ue.completion_tokens), 0)::BIGINT AS completion_tokens,
    COALESCE(SUM(ue.prompt_tokens + ue.completion_tokens), 0)::BIGINT AS total_tokens,
    COALESCE(AVG(ue.latency_ms), 0)::DOUBLE PRECISION AS avg_latency_ms,
    COALESCE(AVG(ue.tok_per_sec), 0)::DOUBLE PRECISION AS avg_tok_per_sec
FROM users u
LEFT JOIN usage_events ue ON ue.user_id = u.id
GROUP BY u.id, u.email, u.role, u.cloud_access, u.token_limit;
