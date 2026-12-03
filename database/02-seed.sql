-- ============================================================================
-- Simple_Domain — Seed inicial idempotente (PostgreSQL 16)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Política global de modelos por defecto
INSERT INTO models_policy (id, enabled_models, global_recommended, recommended_by_user)
VALUES (1, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
