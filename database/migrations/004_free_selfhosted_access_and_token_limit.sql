-- ============================================================================
-- Migración 004: modelo gratuito/autoalojado.
-- - Acceso opcional por usuario a proveedores cloud (cloud_access).
-- - Límite opcional de tokens por usuario (token_limit NULL = ilimitado).
-- - Sin planes, precios, suscripciones ni webhooks de pago.
--
-- IMPORTANTE: esta migración es ADITIVA e idempotente. No elimina usuarios,
-- no toca password_hash y no modifica credenciales existentes.
-- ============================================================================

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS cloud_access BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_limit BIGINT NULL;

-- Conserva el acceso de usuarios que ya tenían un plan cloud, sin tocar credenciales.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'users' AND column_name = 'plan'
    ) THEN
        UPDATE users
        SET cloud_access = TRUE
        WHERE role <> 'admin'
          AND cloud_access = FALSE
          AND plan IN ('pro', 'enterprise');
    END IF;
END $$;

-- Columnas heredadas que ya no usa la aplicación. Se dejan intactas para no
-- destruir datos locales. Si confirmas que no necesitas el historial de planes,
-- puedes ejecutar manualmente (con backup previo):
--
--   ALTER TABLE users DROP CONSTRAINT IF EXISTS users_plan_check;
--   ALTER TABLE users DROP COLUMN IF EXISTS plan;
--   ALTER TABLE subscriptions DROP COLUMN IF EXISTS plan_id;
--   ALTER TABLE subscriptions DROP COLUMN IF EXISTS status;
--   ALTER TABLE subscriptions DROP COLUMN IF EXISTS custom_quota_limit;
--   ALTER TABLE cloud_policies DROP COLUMN IF EXISTS allowed_plans;
--   DROP TABLE IF EXISTS webhook_events;

COMMIT;
