-- ============================================================================
-- Migración 006: Credenciales Externas (BYOK), Proveedores Cloud y Uso por Origen
-- Idempotente y segura para ejecución repetida sin pérdida de datos.
-- ============================================================================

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

CREATE INDEX IF NOT EXISTS idx_external_credentials_user
    ON external_credentials (user_id, provider);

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
CREATE INDEX IF NOT EXISTS idx_usage_events_origin_provider
    ON usage_events (origin, provider, timestamp DESC);
