# Runbook de Verificación Final — Simple Domain

Guía breve y copiable para ejecutar en entorno local/CI todas las comprobaciones que requieren dependencias instaladas, Docker, PostgreSQL, Redis, Linux symlinks, Playwright o `k6`.

> **Nota:** No guardes secretos reales en el repositorio ni en el historial de shell compartido.

---

## 1. Variables obligatorias en `.env`

Copia `.env.example` a `.env` en la raíz del proyecto y define secretos únicos y aleatorios de **al menos 32 caracteres y distintos entre sí**:

```bash
# Generar cada valor por separado (64 chars hex)
openssl rand -hex 32
```

En PowerShell (Windows):

```powershell
1..6 | ForEach-Object { -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Minimum 0 -Maximum 256) }) }
```

Variables requeridas en `.env`:

```dotenv
POSTGRES_PASSWORD=<secreto_unico_pg>
REDIS_PASSWORD=<secreto_unico_redis>

# Todos >= 32 caracteres y distintos entre sí
CONTROL_PLANE_SECRET=<secreto_unico_1_min_32_chars>
CONTROL_PLANE_MASTER_KEY=<secreto_unico_2_min_32_chars>
CONTROL_PLANE_INTERNAL_SECRET=<secreto_unico_3_min_32_chars>
DOC_SIGNING_SECRET=<secreto_unico_4_min_32_chars>

ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

---

## 2. Instalaciones

### Dependencias Node.js

```bash
cd agentic_gateway && npm ci
cd ../frontend && npm ci
```

### Playwright (E2E)

```bash
cd frontend
npm i -D @playwright/test
npx playwright install chromium
# En Linux CI:
# npx playwright install --with-deps chromium
```

### Fuentes locales opcionales (cerrar CSP a `'self'`)

Si deseas eliminar orígenes externos de fuentes en la CSP del frontend:

```bash
cd frontend
npm i @fontsource/inter @fontsource/jetbrains-mono
```

### `k6` (pruebas de carga y concurrencia)

```bash
# macOS
brew install k6

# Windows (winget o chocolatey)
winget install k6 --source winget

# Debian / Ubuntu
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install -y k6
```

---

## 3. Arranque de servicios con Docker Desktop

1. Inicia **Docker Desktop** y espera a que el daemon esté disponible.
2. Levanta el stack completo con build:

```bash
docker compose up --build -d
```

3. Verifica salud de los contenedores:

```bash
docker compose ps
curl -fsS http://127.0.0.1:4100/health/ready
curl -fsS http://127.0.0.1:3001/health
```

---

## 4. Verificaciones automatizadas

### 4.1 Frontend: `tsc --noEmit` y `vite build` (tamaño de `vendor-syntax`)

```bash
cd frontend
npx tsc --noEmit
npx vite build
# Inspeccionar tamaño del chunk vendor-syntax generado en dist/assets/
ls -lh dist/assets/*vendor-syntax* 2>/dev/null || ls -lh dist/assets/*.js
```

En PowerShell:

```powershell
Set-Location frontend
npx tsc --noEmit
npx vite build
Get-ChildItem dist\assets\*vendor-syntax* | Select-Object Name, Length
```

### 4.2 Gateway: 9 suites dependientes de `pg` (y suite completa)

Una vez ejecutado `npm ci` en `agentic_gateway/` y con PostgreSQL/Redis levantados:

```bash
cd agentic_gateway
export DATABASE_URL="postgres://relic:${POSTGRES_PASSWORD}@127.0.0.1:5432/relic_db"
export REDIS_URL="redis://:${REDIS_PASSWORD}@127.0.0.1:6379"
export CONTROL_PLANE_URL="http://127.0.0.1:4100"
export CONTROL_PLANE_INTERNAL_SECRET="$CONTROL_PLANE_INTERNAL_SECRET"

# Suite completa (incluye las 9 suites que requieren pg instalado)
npm test
npm run lint
```

### 4.3 Gateway: tests de *symlinks* Linux dentro del contenedor

Ejecutar dentro de `agentic_gateway` (entorno Linux donde la creación de symlinks no requiere privilegios de Windows):

```bash
docker compose exec agentic_gateway node --test tests/fsExplorer.test.mjs tests/sprint5SandboxAndGuard.test.mjs
```

### 4.4 `relic_mcp`: tests Rust

```bash
cd relic_mcp
cargo clippy -p relic_server -p relic_mcp -- -D clippy::unwrap_or_default
cargo test
```

### 4.5 Smoke E2E de producto

```bash
BASE_URL=http://127.0.0.1:3001 \
TOKEN="$AUTH_TOKEN" \
node scripts/smoke_w4_product.mjs
```

> `SMOKE_INSECURE_TLS=1` se rechaza cuando `NODE_ENV=production`. Para omitir el chat o `/health`, usa `SMOKE_SKIP_CHAT=1` o `SMOKE_SKIP_HEALTH=1`.

### 4.6 Prueba concurrente de 10 peticiones paralelas contra PostgreSQL (`consumo_final <= token_limit`)

Con `control_plane` y `postgres` activos, usando un usuario **no-admin** con `token_limit` finito:

```bash
k6 run \
  -e CONTROL_PLANE_URL=http://127.0.0.1:4100 \
  -e USER_EMAIL="$LOADTEST_EMAIL" \
  -e USER_PASSWORD="$LOADTEST_PASSWORD" \
  -e INTERNAL_SECRET="$CONTROL_PLANE_INTERNAL_SECRET" \
  -e RACE_VUS=10 \
  -e REQUESTED_MAX_TOKENS=200 \
  scripts/load/preflight_and_quota_race.js
```

Verifica que:
- Sin `X-Internal-Secret`, `GET /api/internal/chat-preflight` responde `401`.
- Con `X-Internal-Secret`, no devuelve `429` ni `5xx`.
- Tras las 10 peticiones paralelas (`RACE_VUS=10`, o hasta `20`), `consumo_final <= token_limit` (`quota_invariant_violated_rate == 0`).

### 4.7 Playwright (`@mock` y `@live`)

```bash
cd frontend
# Suite mock (sin stack real)
npx playwright test --grep @mock

# Suite live (requiere docker compose arriba y credenciales de prueba)
npx playwright test --grep @live
```

### 4.8 Pruebas de carga `k6` (`50` / `200` / `1.000` VUs + `soak`)

#### Lecturas calientes y `/v1/bootstrap` (`50` / `200` / `1.000` VUs)

```bash
k6 run \
  -e GATEWAY_URL=http://127.0.0.1:3001 \
  -e CONTROL_PLANE_URL=http://127.0.0.1:4100 \
  -e AUTH_TOKEN="$AUTH_TOKEN" \
  -e PROFILE=ramp \
  scripts/load/bootstrap_and_reads.js
```

#### `soak` (ej. 30 minutos)

```bash
k6 run \
  -e GATEWAY_URL=http://127.0.0.1:3001 \
  -e CONTROL_PLANE_URL=http://127.0.0.1:4100 \
  -e AUTH_TOKEN="$AUTH_TOKEN" \
  -e PROFILE=soak \
  -e SOAK_VUS=50 \
  -e SOAK_DURATION=30m \
  scripts/load/bootstrap_and_reads.js
```

#### Streams SSE concurrentes y desconexiones abruptas (`50` / `200` / `1.000` VUs)

```bash
for VUS in 50 200 1000; do
  k6 run \
    -e GATEWAY_URL=http://127.0.0.1:3001 \
    -e AUTH_TOKEN="$AUTH_TOKEN" \
    -e TARGET_VUS="$VUS" \
    -e ABRUPT_TIMEOUT=1500ms \
    scripts/load/sse_concurrent.js
done
```

#### Polling `/api/admin/servers`, WebSocket `/ws/servers` y degradación del motor (`429`/`503`)

```bash
k6 run \
  -e CONTROL_PLANE_URL=http://127.0.0.1:4100 \
  -e GATEWAY_URL=http://127.0.0.1:3001 \
  -e ADMIN_EMAIL="$ADMIN_EMAIL" \
  -e ADMIN_PASSWORD="$ADMIN_PASSWORD" \
  -e DURATION=1m \
  scripts/load/admin_servers_and_degradation.js
```

---

## 5. Ítems menores opcionales de backend pendientes

1. **Subscriber Redis `auth:revoked` en `agentic_gateway`:** invalidar en tiempo real las cachés positivas de auth/política por token cuando Control Plane publique revocaciones de sesión o `logout-all`.
2. **Tabla `schema_migrations` separada en PostgreSQL:** registrar migraciones aplicadas por versión/checksum de forma independiente al bootstrap actual de esquema.
