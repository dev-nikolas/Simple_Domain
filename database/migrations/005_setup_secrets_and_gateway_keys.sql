-- ============================================================================
-- Migración 005: Setup First-Run, Secretos Versionados y Gateway API Keys
-- Idempotente y segura para ejecución repetida sin pérdida de datos.
-- ============================================================================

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

CREATE INDEX IF NOT EXISTS idx_gateway_api_keys_user
    ON gateway_api_keys (user_id);

CREATE INDEX IF NOT EXISTS idx_gateway_api_keys_prefix
    ON gateway_api_keys (key_prefix);
