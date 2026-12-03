-- ============================================================================
-- Migración 002: constraint de plan en users, campos de verificación de email
-- y tabla token_ledger para auditoría idempotente de ajustes de cuota.
-- Idempotente y segura para ejecutar en bases de datos existentes (sin drop).
-- ============================================================================

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_token TEXT NULL;

UPDATE users
SET plan = 'free'
WHERE plan IS NULL OR plan NOT IN ('none', 'free', 'pro', 'enterprise');

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'users_plan_check'
          AND conrelid = 'users'::regclass
    ) THEN
        ALTER TABLE users
            ADD CONSTRAINT users_plan_check
            CHECK (plan IN ('none', 'free', 'pro', 'enterprise'));
    END IF;
END $$;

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

COMMIT;
