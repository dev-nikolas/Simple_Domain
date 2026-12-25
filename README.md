<div align="center">
  <img src="frontend/public/relic_mark.svg" alt="RELIC Logo" width="128" />
  <h1>RELIC // Simple Domain</h1>
  <p>
    <strong>Plataforma soberana de IA y agentes autónomos: local-first, determinista y verificable en sandbox.</strong><br />
    <em>Diseñada para correr en tu propio hardware (CPU, VPS o local), sin depender de GPUs costosas ni ceder el control de tus datos.</em>
  </p>
</div>

---

## ¿Qué es RELIC?

**RELIC** (junto con su plano de control y orquestación **Simple Domain**) es una suite autoalojada para inferencia y ejecución agéntica donde importa **demostrar y controlar**, no solo chatear:

- **Soberanía y local-first:** opera en tu infraestructura (*on-premise*, VPS o estación local) sin telemetría obligatoria ni fuga de código o datos sensibles.
- **Eficiencia real en CPU:** motor nativo en **C99/C11** sin dependencias externas en runtime, con núcleos SIMD (`AVX2`/`FMA`), cuantizaciones compactas (`Q4_0_FP16_4X4`, `TERNARY_TL2`), caché *Radix KV* y telemetría real de memoria (`model_mapped_bytes`, `kv_bytes_reserved`, `process_rss_mb`).
- **Ruta dual sin fricción (`GGUF` + `.relic`):** carga modelos `.gguf` directamente vía `mmap` para probar al instante sin conversión obligatoria, o usa cartuchos `.relic` optimizados para cargas recurrentes.
- **Gobernanza y ejecución contenida:** RBAC granular (`admin`, `analyst`, `operator`, `user`), separación estricta de credenciales (llaves personales de gateway frente a proveedores externos `BYOK`/`AWS`/`Azure`), modo *air-gapped*, *Action Guard* con aprobación sobre *diff*, *Run Ledger* con *rollback* y sandboxing de rutas/`git worktree`.

---

## Arquitectura

```text
               [ Cliente Local / Docker / Red / VPS+SSH ]
                                   │
                                   ▼
                ┌──────────────────────────────────────┐
                │          Simple Domain UI            │
                │    (React 18 + TS + Vite + Nginx)    │
                │   Home · /setup · Chat · Modelos ·   │
                │                Admin                 │
                └──────────────────┬───────────────────┘
                                   │
                 ┌─────────────────┴─────────────────┐
                 ▼                                   ▼
   ┌───────────────────────────┐       ┌───────────────────────────┐
   │       Control Plane       │       │      Agentic Gateway      │
   │    (.NET + PG + Redis)    │       │       (Node.js ESM)       │
   │                           │       │                           │
   │  • Auth, RBAC, invites    │       │  • REST / SSE & auto-tune │
   │  • Quotas & audit export  │       │  • Air-gap & RBAC guard   │
   │  • Async Npgsql + limits  │       │  • Redis pub/sub revoke   │
   │  • Backup / Restore       │       │  • Action Guard & Sandbox │
   └─────────────┬─────────────┘       └─────────────┬─────────────┘
                 │                                   │
                 └─────────────────┬─────────────────┘
                                   ▼
                ┌──────────────────────────────────────┐
                │        RELIC Engine (C99/C11)        │
                │  mmap GGUF & .relic · Radix KV ·     │
                │  Verificador simbólico               │
                └──────────────────────────────────────┘
```

---

## Qué incluye la suite

| Componente | Responsabilidad principal |
| :--- | :--- |
| **[`frontend/`](frontend/)** | UI React dividida por dominios (`home`, `user`, `admin`), asistente inicial `/setup`, estimador por gamas de hardware, catálogo de modelos con marcas SVG inline, fuentes autoalojadas (`@fontsource`) con CSP estricta (`'self'`), sincronización de sesión entre pestañas, diálogos accesibles (`Dialog`), visor de auditoría exportable y panel *Action Guard* / *Run Ledger*. |
| **[`agentic_gateway/`](agentic_gateway/)** | Endpoints REST/SSE (`/v1/*`), instancia única de `ChatOrchestratorService`, prefijo estable para *Radix KV*, revocación inmediata vía canal Redis `auth:revoked`, rate limiting y límite de streams SSE en Redis, propagación de `429` con `Retry-After`, auto-tuner por hardware, adaptadores (`BYOK`, `AWS Bedrock`, `Azure OpenAI`), guardia RBAC y sandbox de rutas/`git worktree`. |
| **[`control_plane/`](control_plane/)** | Autenticación JWT con `TokenVersion`, secretos cifrados en reposo (`AES-256-GCM`), llaves personales de gateway, credenciales externas enmascaradas en UI, RBAC granular, invitaciones, auditoría exportable (JSON/CSV), Backup/Restore cifrado, *hot paths* Npgsql asíncronos, `ConcurrencyLimiter` acotado (`429` + `Retry-After`) y probes `/health/live` y `/health/ready`. |
| **[`database/`](database/)** | Esquema base (`01-schema.sql`), migraciones incrementales idempotentes (`001`–`008`) y registro en `schema_migrations` protegido con `pg_advisory_lock` en PostgreSQL, junto con Redis para caché, rate-limit y pub/sub de revocación. |
| **[`relic_mcp/`](relic_mcp/)** | Microkernel de verificación y herramientas en Rust (`relic_core`, `relic_server`, `relic_mcp`) conectado por JSON-RPC desde el gateway. |
| **[`RELIC-project/`](../RELIC-project/)** | Motor nativo en C99/C11 (`relic_ai`) con soporte dual `GGUF` (`mmap`) y `.relic`, consumido por HTTP/OpenAI como caja negra o imagen Docker Hub. |

### Puertos por defecto (Docker Compose)

| Servicio | Puerto Host | Puerto Contenedor | Perfil |
| :--- | :---: | :---: | :--- |
| **Frontend** (`React / Vite / Nginx`) | `5173` | `5173` | Default |
| **Agentic Gateway** (`Node.js`) | `3001` | `3000` | Default |
| **Control Plane** (`.NET`) | `4100` | `4100` | Default |
| **RELIC Engine** (`relic_ai`) | `8086` | `8080` | `local-cpu` |
| **PostgreSQL / Redis** | Interno | `5432` / `6379` | Default |

---

## Inicio Rápido

### 1. Configurar el entorno (Local vs. VPS)

La configuración está separada por carpeta:

- **Local/personal (raíz):** `docker-compose.yml` + `.env.example` (sin proxy/Tailscale, URLs `localhost`/`127.0.0.1`).
- **VPS:** `vps/docker-compose.yml` + `vps/.env.example` (incluye `docker-socket-proxy` aislado en red interna y defaults para Tailscale).

> El motor RELIC (C) se usa como imagen Docker Hub: `ab1deveolper/relic-engine:latest` (no necesitas clonar `RELIC-project`). Monta tus modelos en `./models/`.

Variables obligatorias en `.env` (genera claves únicas de al menos 32 caracteres con `openssl rand -hex 32`):

- `POSTGRES_PASSWORD`
- `REDIS_PASSWORD`
- `CONTROL_PLANE_SECRET`
- `CONTROL_PLANE_MASTER_KEY`
- `CONTROL_PLANE_INTERNAL_SECRET`

**Local (por defecto, desde la raíz del repo):**
```bash
cd Simple_Domain
cp .env.example .env
# Rellena .env con las 5 claves obligatorias y orígenes permitidos (ALLOWED_ORIGINS)
docker compose up -d --build
# Con motor local en CPU (requiere un modelo .relic en ./models/):
docker compose --profile local-cpu up -d --build
```

**VPS (desde la carpeta `vps/`):**
```bash
cd Simple_Domain/vps
cp .env.example .env
# Edita .env (secretos + ALLOWED_ORIGINS/VITE_* con tu dominio Tailscale)
docker compose --profile local-cpu up -d --build
```

**Detener (en la misma carpeta donde levantaste):**
```bash
docker compose --profile local-cpu down
```

> Nota: las variables `VITE_*` se incrustan en el build del frontend. Si cambias URLs u orígenes, reconstruye el frontend (`docker compose up -d --build frontend`).

### 2. Verificar servicios

```bash
curl -fsS http://127.0.0.1:4100/health/live
curl -fsS http://127.0.0.1:4100/health/ready
curl -fsS http://127.0.0.1:3001/health
curl -fsS http://127.0.0.1:5173/ >/dev/null && echo "frontend ok"
# Si levantaste el perfil local-cpu:
curl -fsS http://127.0.0.1:8086/health
```

### 3. Asistente inicial (`/setup`) y primer modelo

1. Abre `http://localhost:5173` (o tu dominio VPS). Si la instancia no tiene usuarios, verás el acceso directo a `/setup`.
2. Completa el asistente en 4 pasos: idioma, secretos, cuenta administradora raíz y política de registro/red (tras inicializar, `/setup` queda bloqueado con `409 Conflict`).
3. Ve a **Modelos**, elige tu política (`gguf_direct` vía `mmap` para probar rápido sin convertir, o `relic_optimized` para cargas recurrentes), revisa el estimador por gama de hardware y activa un modelo.
4. Si necesitas conectar desde otra máquina, usa el perfil adecuado (`local_network` o `vps_ssh`), genera tu clave personal de gateway y opera con tu token.

### 4. Probar en chat o con smoke test

Desde la UI abre una sesión y envía un prompt técnico para ver el streaming SSE, o ejecuta el *smoke test*:

```bash
node --check scripts/smoke_w4_product.mjs
TOKEN="<jwt_o_api_key>" BASE_URL="http://127.0.0.1:3001" node scripts/smoke_w4_product.mjs
```

---

## Pruebas, Carga y CI

El pipeline [`.github/workflows/ci_quality_gate.yml`](.github/workflows/ci_quality_gate.yml) valida todas las capas en Node.js 22, .NET y Rust:

- **Frontend:** `npx tsc --noEmit`, `npm test` y `npm run build` en `frontend/`.
- **Agentic Gateway:** `npm run lint` y `npm test` (`node --test`) en `agentic_gateway/`, más `node --test scripts/tests_harness_gates.test.mjs`.
- **Control Plane:** `dotnet build --configuration Release` en `control_plane/`.
- **Rust MCP:** `cargo clippy` y `cargo test` en `relic_mcp/`.
- **E2E Playwright:** 5 specs en [`frontend/tests_e2e/specs/`](frontend/tests_e2e/specs/) (`auth_and_routing`, `chat_streaming_and_artifacts`, `agentic_tools_and_security`, `views_and_admin`, `resilience_and_a11y`).
  - La suite `@mock` levanta automáticamente `vite preview` sobre `dist/` (`cd frontend && npm run build && npx playwright test --grep @mock`).
  - La suite `@live` requiere el stack corriendo (`E2E_LIVE=1 npx playwright test --grep @live`).
- **Pruebas de carga (`k6`):** scripts en [`scripts/load/`](scripts/load/) para carreras de cuotas (`preflight_and_quota_race.js`), lecturas calientes (`bootstrap_and_reads.js`), streams SSE concurrentes (`sse_concurrent.js`) y degradación en `/admin/servers` (`admin_servers_and_degradation.js`).

La guía detallada para ejecutar todas las verificaciones de entorno está en [`docs/final_verification_runbook.md`](docs/final_verification_runbook.md).

---

## Seguridad y operación responsable

- **Separación estricta de llaves:** las llaves personales del gateway nunca se mezclan ni se reenvían a proveedores externos (`BYOK`, `AWS Bedrock`, `Azure OpenAI`), cifrados en reposo con `AES-256-GCM`.
- **Modo air-gapped:** con `network_mode = local_only` o `cloud_access = false`, el gateway bloquea llamadas salientes a nubes externas con respuesta determinista.
- **Revocación instantánea:** cualquier cambio de `TokenVersion` o cierre global de sesiones en Control Plane publica en `auth:revoked` (Redis) para invalidar al instante las cachés del gateway.
- **Control agéntico:** permisos por categoría (`read`, `write`, `shell`, `network`) con denegación por defecto, bloqueo de rutas sensibles (`.env`, `.git/hooks`, llaves SSH/PEM), aislamiento por workspace y `git worktree`, aprobación humana sobre `diff` en *Action Guard* y trazabilidad en *Run Ledger*.
- **Protección de frontend:** fuentes autoalojadas (`@fontsource`), CSP estricta (`'self'`), `ErrorBoundary` por módulo y sanitización de Markdown/KaTeX/artefactos.
- **Sin persistencia JSON en Control Plane:** todo el estado y la auditoría viven en PostgreSQL + Redis, con exportación JSON/CSV y respaldo/restauración cifrada.

---

## Documentación del proyecto

- [`docs/README.md`](docs/README.md) — Documentación técnica de arquitectura y rutas.
- [`docs/final_verification_runbook.md`](docs/final_verification_runbook.md) — Runbook de verificación, Playwright y pruebas de carga `k6`.
- [`notas.txt`](notas.txt) — Bitácora de decisiones, experimentos y estado técnico.
