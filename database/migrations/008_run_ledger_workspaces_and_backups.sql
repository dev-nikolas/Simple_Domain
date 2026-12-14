-- ============================================================================
-- Migración 008: Run Ledger, Políticas de Workspace y Backup/Restore Cifrado
-- Idempotente y segura para ejecución repetida sin pérdida de datos.
-- ============================================================================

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
    id                       INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    allowed_roots            JSONB NOT NULL DEFAULT '[]'::jsonb,
    blocked_patterns         JSONB NOT NULL DEFAULT '[]'::jsonb,
    require_worktree_for_code BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
