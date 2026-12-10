<div align="center">
  <img src="frontend/public/relic_logo.svg" alt="RELIC Logo" width="160" />

  # RELIC // Simple Domain

  **Asistente técnico local-first, determinista y verificable en sandbox.**  
  *No es un chatbot generalista: es una suite para razonamiento técnico con trazabilidad y ejecución controlada.*

</div>

---

## Posicionamiento

RELIC (sobre Simple Domain) está diseñado para trabajo técnico local donde importa **demostrar**, no solo responder:

- **Local-first / soberano:** inferencia y orquestación en tu máquina (sin telemetría obligatoria).
- **Determinista y auditable:** respuestas orientadas a evidencia, trazas y contratos estables (SSE/REST).
- **Verificable en sandbox:** ejecución de herramientas/código en entorno controlado (RELIC engine + toolchain sandbox) para validar afirmaciones.
- **Asistente técnico, no chatbot general:** optimizado para ingeniería, análisis forense, reversing y tareas operativas reproducibles; no para conversación abierta genérica.

## Qué incluye este repo (estado real)

Simple Domain es la suite de interfaz + orquestación de RELIC:

- **`frontend/`** (React 19 + Vite + Tailwind): UI conversacional/HUD.
- **`agentic_gateway/`** (Node.js ESM, MVC): API/SSE (`/v1/*`), sesiones, modelos, bootstrap, orquestación de chat.
- **`control_plane/`** (.NET 9): auth/usuarios/roles, políticas, cuota y administración (PostgreSQL + Redis).
- **`database/`**: esquema/seed PostgreSQL 16.
- **`relic_mcp/`**: microkernel MCP (Rust) usado por la integración RELIC.
- **`../RELIC-project`** (externo a este repo): motor/modelos RELIC (`.relic`) y herramientas de sandbox.

Puertos por defecto (Docker Compose): Frontend `5173`, Gateway `3001` (->3000 interno), Control Plane `4100`, Engine local `8086` (->8080 interno), Postgres/Redis internos.

## Inicio rápido (< 10 min)

### Prerrequisitos
- Docker + Docker Compose v2.
- Un modelo RELIC en formato `.relic` disponible en `../RELIC-project/models/` (o define `MODEL_PATH`).
- Puertos libres: `5173`, `3001`, `4100` (y `8086` si usas perfil local de engine).

### 1) Configurar entorno
Crea `.env` en la raíz de `Simple_Domain` (valores de ejemplo; cámbialos en real):

```bash
cat > .env << 'ENV'
POSTGRES_PASSWORD=change_me_local_pg
REDIS_PASSWORD=change_me_local_redis
CONTROL_PLANE_SECRET=change_me_local_hmac_secret
ALLOWED_ORIGINS=http://localhost:5173
# Opcional: perfil/engine
# MODEL_PATH=/app/models/tu_modelo.relic
# RELIC_SERVER_URL=http://relic_ai:8080
ENV
```

### 2) Levantar la suite
```bash
docker compose --profile local-cpu up -d --build
```
Esto levanta Postgres, Redis, Control Plane, Agentic Gateway, Frontend y el engine local (perfil `local-cpu`).

Comprobaciones rápidas:
```bash
curl -fsS http://127.0.0.1:4100/health
curl -fsS http://127.0.0.1:3001/health
```

### 3) Elegir modelo recomendado y cargar
- **Modelo recomendado (primer arranque):** un RELIC cuantizado **Q4_K_M** (balance calidad/RAM/latencia) que quepa en tu equipo. Evita K-quants experimentales si no los habilitaste explícitamente.
- Coloca el archivo `.relic` en `../RELIC-project/models/` (el engine lo detecta al iniciar; también puedes fijar `MODEL_PATH`).
- Abre la UI: [http://localhost:5173](http://localhost:5173).
- En el primer arranque el Control Plane crea el admin inicial y muestra una contraseña de un solo uso en sus logs (`docker logs relic_control_plane`). Cámbiala al entrar. El registro público está deshabilitado: el admin crea las demás cuentas. Luego ve a **Modelos**, selecciona el modelo y pulsa **Activar/Cargar** (warmup).

### 4) Probar
En la UI, crea un chat y envía un prompt técnico (ej. "Resume el estado del sistema y verifica X"). Debes ver respuesta en streaming SSE.

Prueba rápida por API (opcional, con token):
```bash
# Obtén un TOKEN vía login (control plane) y luego:
TOKEN="<jwt>" BASE_URL="http://127.0.0.1:3001" node scripts/smoke_w4_product.mjs
```

## Smoke test E2E (W4)

Script: `scripts/smoke_w4_product.mjs` (Node ESM, sin dependencias externas).

Verifica:
- `GET /v1/bootstrap` responde con estructura mínima (`sessionsSummary`, `modelsOverview`, `engineStatus`).
- `GET /v1/models` responde con catálogo/overview válido.
- `POST /v1/chat/completions` responde en SSE con contrato mínimo (`state`/`text`/`tool_*`/`done`/`error` o `[DONE]`).

Comandos:
```bash
cd /home/user/apps/Simple_Domain
node --check scripts/smoke_w4_product.mjs

# Ejecución (gateway local en 3001; requiere token válido del control plane)
TOKEN="<jwt>" BASE_URL="http://127.0.0.1:3001" node scripts/smoke_w4_product.mjs
```

Variables de entorno soportadas:
- `BASE_URL` (default `http://127.0.0.1:3001`): base del gateway.
- `TOKEN` / `SMOKE_TOKEN`: Bearer token (JWT del control plane).
- `USER_ID` / `SMOKE_USER_ID`: `x-user-id` opcional.
- `TIMEOUT_MS` (default `15000`): timeout por request.
- `SMOKE_CHAT_MODEL`: fuerza el `model` del chat (si no, lo infiere de `/v1/models`/bootstrap).
- `SMOKE_CHAT_PROMPT` (default `Responde solo con: OK`).
- `SMOKE_SKIP_CHAT=1`: omite el check de chat.
- `SMOKE_ALLOW_CHAT_HTTP_ERROR=1`: no falla si chat responde HTTP no-200 (solo para diagnóstico).
- `SMOKE_INSECURE_TLS=1`: permite TLS self-signed (entornos locales).
- `SMOKE_VERBOSE=1`: logs de depuración.

Notas:
- Los endpoints `/v1/*` del gateway requieren auth (Bearer). Sin `TOKEN` verás `401` (fallo esperado del smoke).
- Si no hay engine/modelo cargado, el chat puede devolver error SSE; el smoke valida el contrato SSE cuando la respuesta es 200/stream.

## Ejecución local sin Docker (desarrollo)

`run.py` orquesta servicios locales (engine/MCP/gateway/frontend) en puertos detectados dinámicamente:

```bash
python run.py
```

Para la suite completa con auth/cuota/persistencia usa Docker Compose (incluye control plane + Postgres + Redis).

## Documentación

- **[Documentación técnica](docs/README.md)**: API/arquitectura.
- **[Agentic Gateway](agentic_gateway/README.md)**: MVC, rutas y tests.
- **[Frontend](frontend/README.md)**: UI y hooks.
- **[Skills del entorno](docs/SKILLS.md)**: catálogo de skills.
- **[Notas de conversión de modelos](NOTAS_CONVERSION_MODELOS.md)**: flujo de modelos.

## Seguridad y alcance

- Autenticación JWT HMAC-SHA256, RBAC admin/user, rate-limit y headers de seguridad (ver `AGENTS.md`).
- Sin almacenamiento JSON en control plane (PostgreSQL 16 + Redis 7).
- RELIC está pensado para tareas técnicas verificables; no sustituye juicio humano ni es un asistente generalista.
