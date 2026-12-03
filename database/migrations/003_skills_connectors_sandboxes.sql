-- ============================================================================
-- Migración 003: allowed_paths en user_configs, connectors_state,
-- skills y user_skill_overrides.
-- Idempotente y segura para ejecutar en bases de datos existentes (sin drop).
-- ============================================================================

BEGIN;

ALTER TABLE user_configs
    ADD COLUMN IF NOT EXISTS allowed_paths JSONB NOT NULL DEFAULT '[]'::jsonb;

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

COMMIT;
