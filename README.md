<div align="center">
  <img src="frontend/public/relic_mark.svg" alt="RELIC Logo" width="140" />
  <h1>RELIC // Simple Domain</h1>
  <p>
    <strong>Plataforma soberana de IA y agentes autÃ³nomos: local-first, determinista y verificable en sandbox.</strong><br />
    <em>DiseÃ±ada para correr en tu propio hardware (CPU, VPS o local), sin depender de GPUs costosas ni ceder el control de tus datos.</em>
  </p>
</div>

---

## Â¿QuÃ© es RELIC?

**RELIC** (junto con su plano de control y orquestaciÃ³n **Simple Domain**) es una suite autoalojada para inferencia y ejecuciÃ³n agÃ©ntica donde importa **demostrar y controlar**, no solo chatear:

- **SoberanÃ­a y local-first:** opera en tu infraestructura (*on-premise*, VPS o estaciÃ³n local) sin telemetrÃ­a obligatoria ni fuga de cÃ³digo o datos sensibles.
- **Eficiencia real en CPU:** motor nativo en **C99/C11** sin dependencias externas en runtime, con nÃºcleos SIMD (`AVX2`/`FMA`), cuantizaciones compactas (`Q4_0_FP16_4X4`, `TERNARY_TL2`), cachÃ© *Radix KV* y telemetrÃ­a real de memoria (`model_mapped_bytes`, `kv_bytes_reserved`, `process_rss_mb`).
- **Ruta dual sin fricciÃ³n (`GGUF` + `.relic`):** carga modelos `.gguf` directamente vÃ­a `mmap` para probar al instante sin conversiÃ³n obligatoria, o usa cartuchos `.relic` optimizados para cargas recurrentes.
- **Gobernanza y ejecuciÃ³n contenida:** RBAC granular (`admin`, `operator`, `user`), separaciÃ³n estricta de credenciales (`rlk_gw_*` vs. `BYOK`/`AWS`/`Azure`), bloqueo *air-gapped*, *Action Guard* con aprobaciÃ³n sobre *diff*, *Run Ledger* con *rollback* y sandboxing de rutas/`git worktree`.

---

## Arquitectura

```text
               [ Cliente Local / Docker / Red / VPS+SSH ]
                                   â”‚
                                   â–¼
                â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
                â”‚          Simple Domain UI            â”‚
                â”‚         (React + TS + Vite)          â”‚
                â”‚  Home Â· /setup Â· Modelos Â· Audit     â”‚
                â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
                                   â”‚
                 â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
                 â–¼                                   â–¼
   â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”       â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
   â”‚       Control Plane       â”‚       â”‚      Agentic Gateway      â”‚
   â”‚    (.NET + PG + Redis)    â”‚       â”‚       (Node.js ESM)       â”‚
   â”‚                           â”‚       â”‚                           â”‚
   â”‚  â€¢ Auth, enc:v2, RBAC     â”‚       â”‚  â€¢ Auto-tuner, API / SSE  â”‚
   â”‚  â€¢ Invites & Audit        â”‚       â”‚  â€¢ Air-gap & RBAC guard   â”‚
   â”‚  â€¢ Backup / Restore       â”‚       â”‚  â€¢ Action Guard & Sandbox â”‚
   â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜       â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
                 â”‚                                   â”‚
                 â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
                                   â–¼
                â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
                â”‚        RELIC Engine (C99/C11)        â”‚
                â”‚  mmap GGUF & .relic Â· Radix KV Â·     â”‚
                â”‚  Verificador simbÃ³lico               â”‚
                â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
```

---

## QuÃ© incluye la suite

| Componente | Responsabilidad principal |
| :--- | :--- |
| **[`frontend/`](frontend/)** | UI React dividida por dominios (`home`, `user`, `admin`), asistente inicial `/setup`, estimador por 5 gamas de hardware, desglose de disco, selector `GGUF` vs. `.relic`, gestiÃ³n RBAC/invitaciones, visor `audit_logs` (JSON/CSV) y panel *Action Guard* / *Run Ledger*. |
| **[`agentic_gateway/`](agentic_gateway/)** | Endpoints REST/SSE (`/v1/*`), auto-tuner por hardware, mantenimiento (`/v1/system/storage`), clasificaciÃ³n `local` / `vps` / `cloud`, adaptadores (`BYOK`, `AWS Bedrock`, `Azure OpenAI`), guardia RBAC, sandbox de rutas/`git worktree` y *Action Guard*. |
| **[`control_plane/`](control_plane/)** | AutenticaciÃ³n, secretos cifrados con `enc:v2` (`AES-256-GCM`) separados de JWT, API Keys (`rlk_gw_*`), credenciales externas cifradas (`maskedHint` en UI), RBAC granular, invitaciones (`rlk_inv_*` con `SHA-256`), auditorÃ­a exportable y Backup/Restore cifrado. |
| **[`database/`](database/)** | Esquema y migraciones incrementales idempotentes en PostgreSQL (`001`â€“`008`), junto con Redis para cachÃ© y rate-limit. |
| **[`RELIC-project/`](../RELIC-project/)** | Motor nativo en C99/C11 (`relic_ai`), soporte dual `GGUF` (`mmap`) y `.relic`, mÃ©tricas reales de memoria y alertas Fase C (`THREADS_CAPPED`, `CONTEXT_CAPPED`, `DEGRADED_SWAP_RISK`). |

### Puertos por defecto (Docker Compose)

| Servicio | Puerto Host | Puerto Contenedor | Perfil |
| :--- | :---: | :---: | :--- |
| **Frontend** (`React / Vite`) | `5173` | `5173` | Default |
| **Agentic Gateway** (`Node.js`) | `3001` | `3000` | Default |
| **Control Plane** (`.NET`) | `4100` | `4100` | Default |
| **RELIC Engine** (`relic_ai`) | `8086` | `8080` | `local-cpu` |
| **PostgreSQL / Redis** | Interno | `5432` / `6379` | Default |

---

## Inicio RÃ¡pido

### 1. Configurar el entorno (Local vs VPS)

La configuracion esta separada por carpeta:

- **Local/personal (raiz):** `docker-compose.yml` + `.env.example` (sin proxy/Tailscale, URLs localhost).
- **VPS:** `vps/docker-compose.yml` + `vps/.env.example` (incluye `docker_proxy` y defaults de Tailscale).

> El motor RELIC (C) se usa como imagen Docker Hub: `ab1deveolper/relic-engine:latest` (no necesitas clonar `RELIC-project`). Monta tus modelos en `./models/`.

**Local (por defecto, desde la raiz del repo):**
```bash
cd Simple_Domain
cp .env.example .env
# Edita .env y define secretos fuertes (openssl rand -hex 32)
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

> Nota: Vite (`VITE_*`) se incrusta en el build del frontend. Si cambias URLs/origen, reconstruye el frontend (`--build frontend`).

### 2. Verificar servicios

```bash
curl -fsS http://127.0.0.1:4100/health
curl -fsS http://127.0.0.1:3001/health
curl -fsS http://127.0.0.1:8086/health
```

### 3. Asistente inicial (`/setup`) y primer modelo

1. Abre `http://localhost:5173` (o tu dominio VPS). Si la instancia no tiene usuarios (`0 usuarios`), veras **Nodo sin inicializar** con acceso directo a `/setup`.
2. Completa el asistente en 4 pasos: idioma, secretos CSPRNG, cuenta Admin raiz y politica de registro/red (tras inicializar, `/setup` queda bloqueado con `409 Conflict`).
3. Ve a **Modelos**, elige tu politica (`gguf_direct` via `mmap` para probar rapido sin convertir, o `relic_optimized` para cargas recurrentes), revisa el estimador por gama de hardware y activa un modelo.
4. Si necesitas conectar desde otra maquina, usa el perfil/red adecuado (`local_network` o `vps_ssh`), genera tu API Key de gateway (`rlk_gw_*`) y opera con tu token.

### 4. Probar en chat o por API

Desde la UI abre una sesiÃ³n y envÃ­a un prompt tÃ©cnico para ver la respuesta en streaming SSE, o ejecuta el *smoke test*:

```bash
cd /home/user/apps/Simple_Domain
node --check scripts/smoke_w4_product.mjs
TOKEN="<jwt_o_rlk_gw>" BASE_URL="http://127.0.0.1:3001" node scripts/smoke_w4_product.mjs
```

---

## Seguridad y operaciÃ³n responsable

- **SeparaciÃ³n estricta de llaves:** las llaves de acceso al gateway (`rlk_gw_*`) nunca se mezclan ni se reenvÃ­an a proveedores externos (`BYOK`, `AWS Bedrock`, `Azure OpenAI`), cifrados en reposo con `enc:v2`.
- **Modo air-gapped:** con `network_mode = local_only` o `cloud_access = false`, el gateway bloquea llamadas salientes a nubes externas con respuesta determinista.
- **Control agÃ©ntico:** permisos por categorÃ­a (`read`, `write`, `shell`, `network`) con denegaciÃ³n por defecto, bloqueo de rutas sensibles (`.env`, `.git/hooks`, llaves SSH/PEM), aislamiento en `git worktree`, aprobaciÃ³n humana sobre `diff` en *Action Guard* y trazabilidad en *Run Ledger*.
- **Sin persistencia JSON en Control Plane:** todo el estado y la auditorÃ­a viven en PostgreSQL + Redis, con exportaciÃ³n JSON/CSV y respaldo/restauraciÃ³n cifrada.

---

## DocumentaciÃ³n del proyecto

- [`docs/README.md`](docs/README.md) â€” DocumentaciÃ³n tÃ©cnica y guÃ­as por mÃ³dulo.
- [`notas.txt`](notas.txt) â€” BitÃ¡cora de decisiones, experimentos y estado tÃ©cnico.
- [`../AGENTS.md`](../AGENTS.md) â€” Convenciones del repositorio, fronteras de mÃ³dulos y puertas de verificaciÃ³n.
