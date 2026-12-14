<div align="center">
  <img src="frontend/public/relic_mark.svg" alt="RELIC Logo" width="140" />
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
- **Gobernanza y ejecución contenida:** RBAC granular (`admin`, `operator`, `user`), separación estricta de credenciales (`rlk_gw_*` vs. `BYOK`/`AWS`/`Azure`), bloqueo *air-gapped*, *Action Guard* con aprobación sobre *diff*, *Run Ledger* con *rollback* y sandboxing de rutas/`git worktree`.

---

## Arquitectura

```text
               [ Cliente Local / Docker / Red / VPS+SSH ]
                                   │
                                   ▼
                ┌──────────────────────────────────────┐
                │          Simple Domain UI            │
                │         (React + TS + Vite)          │
                │  Home · /setup · Modelos · Audit     │
                └──────────────────┬───────────────────┘
                                   │
                 ┌─────────────────┴─────────────────┐
                 ▼                                   ▼
   ┌───────────────────────────┐       ┌───────────────────────────┐
   │       Control Plane       │       │      Agentic Gateway      │
   │    (.NET + PG + Redis)    │       │       (Node.js ESM)       │
   │                           │       │                           │
   │  • Auth, enc:v2, RBAC     │       │  • Auto-tuner, API / SSE  │
   │  • Invites & Audit        │       │  • Air-gap & RBAC guard   │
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
| **[`frontend/`](frontend/)** | UI React dividida por dominios (`home`, `user`, `admin`), asistente inicial `/setup`, estimador por 5 gamas de hardware, desglose de disco, selector `GGUF` vs. `.relic`, gestión RBAC/invitaciones, visor `audit_logs` (JSON/CSV) y panel *Action Guard* / *Run Ledger*. |
| **[`agentic_gateway/`](agentic_gateway/)** | Endpoints REST/SSE (`/v1/*`), auto-tuner por hardware, mantenimiento (`/v1/system/storage`), clasificación `local` / `vps` / `cloud`, adaptadores (`BYOK`, `AWS Bedrock`, `Azure OpenAI`), guardia RBAC, sandbox de rutas/`git worktree` y *Action Guard*. |
| **[`control_plane/`](control_plane/)** | Autenticación, secretos cifrados con `enc:v2` (`AES-256-GCM`) separados de JWT, API Keys (`rlk_gw_*`), credenciales externas cifradas (`maskedHint` en UI), RBAC granular, invitaciones (`rlk_inv_*` con `SHA-256`), auditoría exportable y Backup/Restore cifrado. |
| **[`database/`](database/)** | Esquema y migraciones incrementales idempotentes en PostgreSQL (`001`–`008`), junto con Redis para caché y rate-limit. |
| **[`RELIC-project/`](../RELIC-project/)** | Motor nativo en C99/C11 (`relic_ai`), soporte dual `GGUF` (`mmap`) y `.relic`, métricas reales de memoria y alertas Fase C (`THREADS_CAPPED`, `CONTEXT_CAPPED`, `DEGRADED_SWAP_RISK`). |

### Puertos por defecto (Docker Compose)

| Servicio | Puerto Host | Puerto Contenedor | Perfil |
| :--- | :---: | :---: | :--- |
| **Frontend** (`React / Vite`) | `5173` | `5173` | Default |
| **Agentic Gateway** (`Node.js`) | `3001` | `3000` | Default |
| **Control Plane** (`.NET`) | `4100` | `4100` | Default |
| **RELIC Engine** (`relic_ai`) | `8086` | `8080` | `local-cpu` |
| **PostgreSQL / Redis** | Interno | `5432` / `6379` | Default |

---

## Inicio Rápido

### 1. Configurar el entorno

Crea `.env` en `Simple_Domain/` a partir de [`.env.example`](.env.example) y define secretos fuertes antes de exponer cualquier puerto:

```bash
cp .env.example .env
# O genera secretos con: openssl rand -hex 32
cat > .env << 'ENV'
POSTGRES_PASSWORD=change_me_local_pg
REDIS_PASSWORD=change_me_local_redis
CONTROL_PLANE_SECRET=change_me_control_plane_secret_32b_min
ALLOWED_ORIGINS=http://localhost:5173
ENV
```

### 2. Levantar los servicios

```bash
docker compose --profile local-cpu up -d --build
```

Verifica la salud de los servicios principales:

```bash
curl -fsS http://127.0.0.1:4100/health
curl -fsS http://127.0.0.1:3001/health
curl -fsS http://127.0.0.1:8086/health
```

### 3. Asistente inicial (`/setup`) y primer modelo

1. Abre `http://localhost:5173`. Si la instancia no tiene usuarios (`0 usuarios`), verás **«Nodo sin inicializar»** con acceso directo a `/setup`.
2. Completa el asistente en 4 pasos: idioma, secretos CSPRNG, cuenta Admin raíz y política de registro/red (tras inicializar, `/setup` queda bloqueado con `409 Conflict`).
3. Ve a **Modelos**, elige tu política (`gguf_direct` vía `mmap` para probar rápido sin convertir, o `relic_optimized` para cargas recurrentes), revisa el estimador por gama de hardware y activa un modelo.
4. Si necesitas conectar desde otra máquina o Docker local hacia una VPS, configura el perfil (`local_network` o `vps_ssh`), genera tu API Key de gateway (`rlk_gw_*`) y opera con tu token.

### 4. Probar en chat o por API

Desde la UI abre una sesión y envía un prompt técnico para ver la respuesta en streaming SSE, o ejecuta el *smoke test*:

```bash
cd /home/user/apps/Simple_Domain
node --check scripts/smoke_w4_product.mjs
TOKEN="<jwt_o_rlk_gw>" BASE_URL="http://127.0.0.1:3001" node scripts/smoke_w4_product.mjs
```

---

## Seguridad y operación responsable

- **Separación estricta de llaves:** las llaves de acceso al gateway (`rlk_gw_*`) nunca se mezclan ni se reenvían a proveedores externos (`BYOK`, `AWS Bedrock`, `Azure OpenAI`), cifrados en reposo con `enc:v2`.
- **Modo air-gapped:** con `network_mode = local_only` o `cloud_access = false`, el gateway bloquea llamadas salientes a nubes externas con respuesta determinista.
- **Control agéntico:** permisos por categoría (`read`, `write`, `shell`, `network`) con denegación por defecto, bloqueo de rutas sensibles (`.env`, `.git/hooks`, llaves SSH/PEM), aislamiento en `git worktree`, aprobación humana sobre `diff` en *Action Guard* y trazabilidad en *Run Ledger*.
- **Sin persistencia JSON en Control Plane:** todo el estado y la auditoría viven en PostgreSQL + Redis, con exportación JSON/CSV y respaldo/restauración cifrada.

---

## Documentación del proyecto

- [`docs/README.md`](docs/README.md) — Documentación técnica y guías por módulo.
- [`notas.txt`](notas.txt) — Bitácora de decisiones, experimentos y estado técnico.
- [`../AGENTS.md`](../AGENTS.md) — Convenciones del repositorio, fronteras de módulos y puertas de verificación.
