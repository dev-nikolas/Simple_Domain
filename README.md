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

**RELIC** (junto con su panel web y orquestador **Simple Domain**) te permite ejecutar modelos de IA y agentes directamente en tu propio equipo o servidor, sin depender de servicios en la nube ni GPUs costosas:

- **Tus datos se quedan contigo:** corre en local, en un VPS o en tu red privada, sin telemetría obligatoria ni envío de información a terceros.
- **Rápido en CPU:** utiliza un motor propio en **C99/C11** optimizado con instrucciones `AVX2`/`FMA` (y soporte `ARM64 NEON/SDOT+FP16`), cuantización compacta y caché *Radix KV* para aprovechar al máximo la memoria y el procesador.
- **Compatible con `GGUF` y `.relic`:** prueba modelos `.gguf` (`Q4_0`, `Q4_K_M`, `Q5_K`, `Q6_K`) al instante sin convertirlos (`Q4_K`/`Q5_K` se reempacan en streaming de 4 filas a `Q4_0_FP16_4X4`, preservando `Q6_K` y `lm_head` en `INT8_ROW`), o conviértelos a `.relic` para cargarlos de forma recurrente con menos consumo.
- **Multi-arquitectura estándar:** soporte para `Qwen2`/`Qwen3`, `Llama-3` (RoPE scaling), `Mistral` (*sliding window*), `Phi-3/4`, `Gemma-2/3` (`1+w` RMSNorm, `GeGLU_tanh`, *soft-capping*, *post-norms*) y `DeepSeek-V2/V3/R1` (MLA con KV comprimida + Sparse MoE).
- **Control y seguridad por defecto:** incluye roles y permisos por usuario, separación de credenciales (llaves locales vs. proveedores externos como `BYOK`, `AWS` o `Azure`), modo sin conexión (*air-gapped*), aprobación previa antes de aplicar cambios y entorno aislado para las herramientas del agente.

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

> El motor RELIC (C) se usa como imagen Docker Hub: **`ab1deveolper/relic-engine:latest`** (actual: **`4f44ded`**, digest `sha256:cbcd0ba481208a855a320e7db8e5e6ad346a1711634d46f879401b502dbb716d`; no necesitas clonar `RELIC-project`). Monta tus modelos en `./models/`.

**Estado local verificado (`2026-12-26`, perfil `local-cpu`):**
- Imagen activa: `ab1deveolper/relic-engine:4f44ded` (`:latest`).
- Modelo cargado: `MODEL_PATH=/app/models/Qwen2.5-Coder-3B-Instruct-abliterated-Q4_K_M.gguf` (`1840.5 MB` GGUF → **`1960.1 MB` en RAM (`+6.5%`)**, `process_rss_mb=1969 MB`, `effective_context_tokens=8192`, `RELIC_THREADS=2`).
- Todos los contenedores (`relic_engine_local`, `agentic_gateway`, `relic_control_plane`, `relic_frontend`, `relic_postgres`, `relic_redis`) en estado `Up (healthy)` y `GET http://127.0.0.1:8086/health` respondiendo `200 OK`.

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

### 4. Ajustar CPU, RAM y timeout del motor

En Windows con Docker Desktop (WSL2), el contenedor solo usa por defecto la mitad de la RAM física y pocos núcleos. Si tienes un equipo más potente (por ejemplo, 32 GB de RAM y 8+ núcleos), puedes ampliar la capacidad así:

1. **Crea o edita `%USERPROFILE%\.wslconfig` en Windows:**
   ```ini
   [wsl2]
   memory=24GB
   processors=8
   ```
   Aplica el cambio con `wsl --shutdown` y vuelve a abrir Docker Desktop.

2. **Ajusta los hilos y el timeout en `Simple_Domain/.env`** (variables documentadas también en [`docker-compose.yml`](docker-compose.yml)):
   ```dotenv
   # Núcleos físicos reales dedicados a inferencia (no exceder núcleos físicos para evitar contención SMT).
   # Ejemplo: en un Intel i7-6500U (2C/4T) el óptimo es 2; en un 8C/16T usa 8.
   RELIC_THREADS=2
   # Tiempo máximo de espera por respuesta/prefill (ms). Súbelo en modelos >= 1.5B en CPU.
   ENGINE_IDLE_TIMEOUT_MS=180000
   ```

3. **Aplica los cambios:**
   ```bash
   docker compose --profile local-cpu up -d
   ```

> Nota: un modelo solo consume la RAM que necesitan sus pesos y su caché de contexto (por ejemplo, un modelo de `1.5B` cuantizado usa ~`1–1.5 GB`). Más RAM libre te permite cargar modelos más grandes (`3B–14B`) o ventanas de contexto mayores.

### 5. Probar en chat o con smoke test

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
