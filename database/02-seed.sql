-- ============================================================================
-- Simple_Domain — Seed inicial idempotente (PostgreSQL 16)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Usuarios por defecto (hashes BCrypt coste 12)
INSERT INTO users (id, email, name, password_hash, role, plan, active_account)
VALUES
    ('usr_admin_001',    'admin',    'Administrador',    crypt('admin123',    gen_salt('bf', 12)), 'admin',   'enterprise', TRUE),
    ('usr_usuario_001',  'usuario',  'Usuario Estándar', crypt('usuario123',  gen_salt('bf', 12)), 'user',    'free',       TRUE),
    ('usr_analista_001', 'analista', 'Analista',         crypt('analista123', gen_salt('bf', 12)), 'analyst', 'pro',        TRUE)
ON CONFLICT DO NOTHING;

-- Política global de modelos por defecto
INSERT INTO models_policy (id, enabled_models, global_recommended, recommended_by_user)
VALUES (1, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Suscripciones por defecto
INSERT INTO subscriptions (id, user_id, plan_id, status, period_start, period_end, tokens_used, custom_quota_limit)
VALUES
    ('sub_admin_001',    'usr_admin_001',    'enterprise', 'active', NOW(), NOW() + INTERVAL '365 days', 0, NULL),
    ('sub_usuario_001',  'usr_usuario_001',  'free',       'active', NOW(), NOW() + INTERVAL '30 days',  0, NULL),
    ('sub_analista_001', 'usr_analista_001', 'pro',        'active', NOW(), NOW() + INTERVAL '30 days',  0, NULL)
ON CONFLICT DO NOTHING;
