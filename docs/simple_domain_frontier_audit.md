# Auditoría Integral de Producción — `Simple_Domain` (Fase 0 · Solo Lectura)

> **Modo de rigor:** `production` (miles de usuarios concurrentes)  
> **Fecha:** 2026-12-23  
> **Alcance auditado:** Exclusivamente `Simple_Domain/` (`frontend/`, `agentic_gateway/`, `relic_mcp/`, `control_plane/`, `database/`, `docker-compose.yml`, `vps/docker-compose.yml`, `frontend/tests_e2e/`, `scripts/`, `.github/workflows/`).  
> **Restricciones cumplidas:** `RELIC-project/` congelado e intacto; `notas.txt` intacto; credenciales y volúmenes DB intactos; **cero archivos de código fuente editados**; **cero dependencias o navegadores instalados** (`Playwright`, `k6`, `autocannon`, `npm install`).

---

## 1. Estado Real Verificado

### 1.1 `git status` inicial (antes de ejecutar builds)
```text
## main...origin/main
 M control_plane/obj/Debug/net11.0/ControlPlane.assets.cache
```
Últimos commits:
```text
ab4ee77 Merge branch 'main' of https://github.com/dev-nikolas/Simple_Domain
b7aab7b Add MIT license
ad94947 refactor: add vps deployment configuration and dockerize frontend service
336eed4 fix(ui,gateway): timer deprecation, warmup timeout, and mobile logout menu
f682e4a fix(models): add resource profiles and allow full-machine auto mode
```

### 1.2 `git status` posterior a `dotnet build`
`control_plane/bin/` y `control_plane/obj/` están **trackeados en git** (hallazgo de higiene). Al ejecutar la verificación solicitada `dotnet build`, solo cambiaron artefactos compilados bajo `control_plane/bin/Debug/net11.0/` y `control_plane/obj/`:
```text
 M control_plane/bin/Debug/net11.0/ControlPlane.runtimeconfig.json
 M control_plane/bin/Debug/net11.0/ControlPlane.staticwebassets.endpoints.json
 M control_plane/bin/Debug/net11.0/ControlPlane.staticwebassets.runtime.json
 M control_plane/obj/ControlPlane.csproj.nuget.dgspec.json
 M control_plane/obj/ControlPlane.csproj.nuget.g.props
 M control_plane/obj/Debug/net11.0/ControlPlane.AssemblyInfo.cs
 M control_plane/obj/Debug/net11.0/ControlPlane.AssemblyInfoInputs.cache
 M control_plane/obj/Debug/net11.0/ControlPlane.GeneratedMSBuildEditorConfig.editorconfig
 M control_plane/obj/Debug/net11.0/ControlPlane.assets.cache
 M control_plane/obj/Debug/net11.0/ControlPlane.csproj.AssemblyReference.cache
 M control_plane/obj/Debug/net11.0/ControlPlane.csproj.CoreCompileInputs.cache
 M control_plane/obj/Debug/net11.0/ControlPlane.csproj.FileListAbsolute.txt
 M control_plane/obj/Debug/net11.0/ControlPlane.genruntimeconfig.cache
 M control_plane/obj/Debug/net11.0/ControlPlane.sourcelink.json
 M control_plane/obj/Debug/net11.0/jsmodules/jsmodules.build.manifest.json
 M control_plane/obj/Debug/net11.0/rbcswa.dswa.cache.json
 M control_plane/obj/Debug/net11.0/rjsmcshtml.dswa.cache.json
 M control_plane/obj/Debug/net11.0/rjsmrazor.dswa.cache.json
 M control_plane/obj/Debug/net11.0/staticwebassets.build.endpoints.json
 M control_plane/obj/Debug/net11.0/staticwebassets.build.json
 M control_plane/obj/Debug/net11.0/staticwebassets.build.json.cache
 M control_plane/obj/Debug/net11.0/staticwebassets.development.json
 M control_plane/obj/project.assets.json
 M control_plane/obj/project.nuget.cache
```
No se modificó ningún archivo fuente (`.ts`, `.tsx`, `.css`, `.mjs`, `.cs`, `.rs`, `.sql`, `.yml`), ni `RELIC-project/`, ni `notas.txt`.

### 1.3 Herramientas y entorno host
| Herramienta / Servicio | Estado verificado | Detalle |
|---|---|---|
| `node` | Presente | `C:\Program Files\nodejs\node.exe` (`v24.14.0`) |
| `npm` | Presente | `C:\Users\Nicolas Pachon\AppData\Roaming\npm\npm.ps1` |
| `dotnet` | Presente | `C:\Program Files\dotnet\dotnet.exe` (SDK `11.0.100`) |
| Docker Desktop | **Detenido** | `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine` |
| `k6` | **NO instalado** | `NOT FOUND` |
| `autocannon` | **NO instalado** | `NOT FOUND` |
| Playwright | **NO declarado** | Ausente en `frontend/package.json` y `package-lock.json` (solo script suelto `frontend/tests_e2e/test_live_chat.py`) |

### 1.4 Salida real de builds y suites de tests

| Capa | Comando | Resultado | Detalle exacto |
|---|---|---|---|
| **Frontend** | `npx --no-install tsc --noEmit` | **Exit `1`** | `npm error npx canceled due to missing packages and no YES option: ["tsc@2.0.4"]` (`node_modules` no instalado en host) |
| **Frontend** | `npm test` (`node --experimental-strip-types --test src/tests/*.test.mjs`) | **Exit `0`** | `tests 13`, `pass 12`, `fail 0`, `skipped 1` (`Gateway unreachable at :4000` — puerto erróneo en test) |
| **Frontend** | `npm run build` (`vite build`) | **Exit `1`** | `"vite" no se reconoce como un comando interno o externo` (`node_modules` no instalado; no existe `frontend/dist/`) |
| **Gateway** | `npm test` (`node --test tests/*.test.mjs`) | **Exit `1`** | `tests 115`, `pass 100`, `fail 15`, `duration_ms 230456.68` (desglose abajo) |
| **Control Plane** | `dotnet build --no-restore` | **Exit `1`** | `NETSDK1064: No se encontró el paquete BCrypt.Net-Next, versión 4.0.3` (1 error, 0 advertencias) |
| **Control Plane** | `dotnet build` (caché local) | **Exit `0`** | `Host desconocido (api.nuget.org:443)`, restauró desde caché local en `42,56 s` → **`Compilación correcta. 0 Advertencia(s), 0 Errores`** (`6m55s`) |

#### Desglose exacto de los 15 fallos de `agentic_gateway` (`node --test`)
- **9 fallos por `ERR_MODULE_NOT_FOUND: Cannot find package 'pg'`** (`node_modules` no instalado en host):
  `controlPlaneIntegration.test.mjs`, `documentTools.test.mjs`, `models.test.mjs`, `modularFeatures.test.mjs`, `namedToolsAndLoop.test.mjs`, `router.test.mjs`, `sequentialAgents.test.mjs`, `sessions.test.mjs`, `skillsAndConnectors.test.mjs`.
- **3 fallos por permisos de Windows (`EPERM: operation not permitted, symlink`)**:
  `fsExplorer.test.mjs:40`, `fsExplorer.test.mjs:142`, `sprint5SandboxAndGuard.test.mjs:9`.
- **3 fallos reales de aserción (independientes de `pg` y symlinks)**:
  1. `tests\hybrid_integration.test.mjs:48` — `assert.ok(output.includes('[DONE]'))` falló (`actual: false`).
  2. `tests\hybrid_integration.test.mjs:72` — `assert.ok(output.includes('```json'))` falló (`actual: false`).
  3. `tests\toolloopTelemetry.test.mjs:84` — `assert.ok(..., 'debe escribir el archivo de telemetría')` falló (`actual: false`).

---

## 2. Métricas y Verificaciones Puntuales

### 2.1 `frontend/src/` (estado real sin confiar en docs)
- **Archivos en `src/`:** `259`
- **Colores hex (`#[0-9a-fA-F]{3,8}` en `.ts/.tsx/.css`):** `57` totales → **`48`** en `src/styles/tokens.css`, **`9`** en `src/styles/brandColors.ts` (logos de terceros), **`0`** fuera de esos dos archivos. *(Nota: `ChatThreeBackground.tsx:26-30` usa 5 literales numéricos JS `0x121212`, `0x1a1a1a`, `0x232323`, `0xc58b2b`, `0xffffff`).*
- **Archivos `> 180` líneas (`18` en total):**
  `ChatThreeBackground.tsx` (290), `ExternalCredentialsPanel.tsx` (284), `ModelsHubView.tsx` (244), `AdminUserDetailDrawer.tsx` (235), `RecommendedModelsGrid.tsx` (232), `AuthView.tsx` (232), `ConnectionProfileCard.tsx` (227), `AdminUsersTableContent.tsx` (218), `SetupWizardView.tsx` (213), `ModelsHubTabsContent.tsx` (200), `AdminUsersTable.tsx` (195), `UserModule.tsx` (194), `useModels.ts` (193), `ResourceBudgetCard.tsx` (191), `UserModelsView.tsx` (188), `modelsApi.ts` (187), `HomePageSections.tsx` (185), `UserModelsSections.tsx` (184). (`InstalledModelsList.tsx` = 180 exactas).
- **Fuentes:** Google Fonts externo (`Inter`, `JetBrains Mono`, `Plus Jakarta Sans`) en `index.html:9-13` con `display=swap` (fallbacks en `tailwind.config.js:88-93`). Sin fuentes locales self-hosted.
- **`ErrorBoundary`:** Existe en `src/components/layout/ErrorBoundary.tsx:18-60`, pero **solo envuelve la raíz** (`src/main.tsx:9-11`), no rutas lazy ni `ArtifactSplitPanel`/`SyntaxHighlighter`.
- **Code-splitting:** `23` usos de `lazy(`. `vendor-syntax` (`vite.config.ts:18-20`) se consume lazy desde `CodeBlock.tsx:14-16` y `ArtifactSplitPanel.tsx:6-8` (sin `frontend/dist/` no hay tamaño compilado medible hoy). `vendor-three` se importa **eagerly** en `HomeView.tsx:17`. `vendor-monaco` es una regla muerta en `vite.config.ts:41-43`.
- **XSS frontend:** `0` usos de `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`, `<iframe>`, `rehype-raw`. `react-markdown` `^10.1.0` + `rehype-katex` escapa HTML y bloquea `javascript:`/`data:` por defecto.
- **Colisión de artefactos (verificada OK):** `ChatFeed.tsx:79-81` envuelve cada mensaje en `<ArtifactSourceProvider value={sourceKey}>` y `ChatMarkdownRenderer.tsx:35-38` genera `${artifactSource}:blk_${offset}_${lang}`. Dos artefactos con el mismo nombre en mensajes distintos no colisionan (respaldado por `artifact_collision.test.mjs`). Solo se recomienda usar IDs estables en lugar de `msg-${idx}`.
- **Contratos sensibles preservados:** `sd_cp_token`, `sd_cp_user`, `simple_domain_user` *(nota: `useRouter.ts:14` lee `simple_domain_user` mientras `controlPlaneAuth.ts:5` guarda `sd_cp_user` — alinear con cuidado)*, `relic_*` (`relic_sessions_backup` desalineado en `useUserProfile.ts:137`), y eventos `relic:modal-open`, `relic:modal-close`, `relic:ui-mode-change`.
- **Menciones literales `\bRELIC\b` (excl. tests):** `48`. **Diálogos `window.confirm`:** `12`. **`data-testid` en toda la UI:** `1`.

### 2.2 Auditoría «Mostrar, no decir» (copy, HUD y jerga interna)
No aparecieron los prefijos literales `>>>`, `///`, `SESIÓN_ACTIVA`, `CMD_CONSOLE`, `PROCESANDO_INFERENCIA`, `EXEC`, `ABORT`, `SEC LEVEL` ni `RIR` en texto UI de producción, pero **sí** hay jerga técnica, métricas ficticias y copy mejorable:

| Archivo:Línea | Texto actual | Reemplazo limpio y sobrio |
|---|---|---|
| `frontend/index.html:8` | `RELIC // COGNITIVE SYSTEM` | `Simple Domain · Asistente de IA` (o `RELIC`) |
| `frontend/src/home/HomeHeroPreview.tsx:11-22` | Métricas ficticias: `18 ms`, `4.2 GB`, `14 activas`, `En línea`, `Aprobada` | Etiquetar como *«Vista de ejemplo»* o mostrar arquitectura real sin cifras simuladas |
| `frontend/src/home/HomePageSections.tsx:22` | `'Cartuchos BM25'` | `'Búsqueda en documentos'` |
| `frontend/src/home/HomePageSections.tsx:48` | `'llave personal de acceso (rlk_gw_*)'` | `'clave personal de acceso'` |
| `frontend/src/home/AuthView.tsx:151` | `'generar secretos criptográficos, crear el Admin raíz y verificar los servicios.'` | `'crear tu cuenta de administrador y comprobar que todo esté listo.'` |
| `frontend/src/components/chat/ChatErrorAlert.tsx:74` | `'Verifica que el motor (relic_cli :8080) o el gateway (:3000) estén en ejecución.'` | `'Comprueba que el servicio de IA esté activo y vuelve a intentarlo.'` |
| `frontend/src/components/chat/ActiveProcessBar.tsx:66` | `Usando conector: ${streamState.tool}` (incluso en modo simple) | Mapear con `FRIENDLY_NAMES` (ej. *«Buscando en la web…»*, *«Leyendo archivo…»*) |
| `frontend/src/components/chat/ToolExecutionCard.tsx:74` | `title={toolName}` | Omitir en modo simple o usar `title={title}` |
| `frontend/src/components/chat/toolExecutionFormatters.ts:27,48-50` | `lang: 'bm25'`, `Requiere aprobación · ${toolName}`, `Falló ${toolName}`, `Ejecutando ${toolName}…` | `'docs'`, `'Requiere tu aprobación'`, `'No se pudo completar'`, `'Trabajando…'` |
| `frontend/src/components/chat/SandboxFeedbackCard.tsx:80-83` | `Verificado en sandbox: Pasó` + `exit 0` | `'Comprobado en entorno seguro: Correcto'` (ocultar `exitCode`/`ms` en simple) |
| `frontend/src/user/views/UserConfigView.tsx:97,142-143` | `'Usar RelicAgent'`, `'Sandbox de Trabajo'`, `'Ruta aislada: /app/workspaces/${id}'` | `'Permitir acciones automáticas'`, `'Archivos de trabajo'` (sin ruta interna del servidor) |
| `frontend/src/admin/views/sections/servers/serviceConsumptionBreakdownBuilder.ts:112` | `'Pesos GGUF/mmap en memoria, Radix KV Cache multi-sesión e inferencia especulativa.'` | Solo en admin/avanzado o `'Modelos en memoria, caché de contexto y aceleración de respuesta.'` |
| `frontend/src/hooks/useModels.ts:88` / `useModelJobs.ts:58` | `¿Quieres activar de todas formas? (se enviará force=true)` | `'¿Quieres activar este modelo de todas formas? Puede usar más memoria de la recomendada.'` |
| `frontend/src/config/routeConfig.ts:17` | `'Auditoría (audit_logs)'` | `'Registro de auditoría'` |
| `frontend/src/components/chat/ChatMessageBubble.tsx:103` | `'Sin contenido de respuesta.'` | `'No se recibió respuesta. Intenta de nuevo.'` |

### 2.3 Topología y puertos (`docker-compose.yml` y `vps/docker-compose.yml`)
| Servicio | Puerto host:contenedor | Healthcheck Compose | Endpoint |
|---|---|---|---|
| `frontend` (Nginx) | `5173:5173` | **Ausente** | Proxy `/health` y `/v1/` → `agentic_gateway:3000` (sin proxy a CP) |
| `agentic_gateway` (Node 22) | `3001:3000` | **Ausente** | `/health` |
| `control_plane` (.NET 11) | `4100:4100` | **Ausente** | `/health`, `/ready` (no `/health/live` ni `/health/ready`) |
| `relic_ai` (local-cpu) | `8086:8080` | **Ausente** | — |
| `postgres` | interno `5432` | `pg_isready` | — |
| `redis` | interno `6379` | `redis-cli -a` (expone clave en argv) | `--maxmemory 256mb allkeys-lru` |
| `docker_proxy` (solo `vps/`) | interno `2375` | **Ausente** | `docker.sock:ro` (`CONTAINERS=1, INFO=1, POST=0`), red bridge compartida |

---

## 3. Tabla Priorizada de Hallazgos Verificados

> Criterio **`Bloqueante` (no apto para producción):** IDOR, SSRF, bypass de sandbox, `docker.sock` mal aislado, fuga de secretos, XSS, race condition de cuota, fuga de memoria no acotada o gate de seguridad roto.

### 3.1 `Bloqueante` (17 hallazgos)

| ID | Capa | Archivo:Línea | Problema | Evidencia real | Solución concreta |
|---|---|---|---|---|---|
| B-01 | Gateway | `agentic_gateway/tools/executors.mjs:330-338, 362-436` | Lectura y escritura/borrado arbitrario de archivos en `read_code_file` y `relic_fs_modify` (sin sandbox ni `ADMIN_ONLY_TOOLS`). | `const filePath = path.resolve(args.path); await fs.readFile(filePath, 'utf-8');` y `handleFsModify` ignora `quarantineDir` si `path.isAbsolute(targetPath)`. | Exigir `allowedPaths` + `fs.realpath` + `isInsideRoot` + bloqueo de `.env`/`.ssh`/`*.pem`/`*.key` + `stat.size` máximo; mover `read_code_file` a `ADMIN_ONLY_TOOLS`. |
| B-02 | MCP (Rust) | `relic_mcp/crates/relic_mcp/src/tools.rs:155-207` | `handle_fs_modify` expuesto por JSON-RPC sin `canonicalize()` ni validación de raíz (permite `remove_dir_all` arbitrario). | Cero checks de ruta antes de `fs::read`/`write`/`remove_dir_all`; además oculta 3 tools en `list_tools()` aunque `VALID_MCP_TOOLS` (`:12-28`) las acepta. | Validar `canonicalize()` contra una raíz fija por workspace en Rust y alinear `list_tools()` con `VALID_MCP_TOOLS`. |
| B-03 | Gateway | `agentic_gateway/tools/githubTools.mjs:11-20, 55-89` + `schemas/networkWebTools.mjs:96, 113` | SSRF completo, escritura arbitraria de archivos y OOM en `github_clone_repo` y `github_download_file` (`defaultEnabled: true`, fuera de `ADMIN_ONLY_TOOLS`). | `resolveSafeTarget` acepta rutas absolutas arbitrarias; `fetch(rawUrl)` sin filtro SSRF/redirects/timeout; `Buffer.from(await resp.arrayBuffer())` sin límite. | Mover a `ADMIN_ONLY_TOOLS` o aislar `destination` al sandbox; validar IP fijada y redirects anti-SSRF; añadir `AbortSignal.timeout`, streaming con tope de bytes y regex estricta para `branch`. |
| B-04 | Gateway | `agentic_gateway/tools/docTools.mjs:10, 12-22, 32-81` | Bypass de sandbox por symlinks en `resolveDocPath` y **fuga de memoria no acotada** en `indexCache = new Map()`. | Usa `path.resolve` + `relative.startsWith('..')` sin `fs.realpath()`; `indexCache` almacena archivos/tokens/TF/DF completos sin límite, TTL ni eviction. | Usar `fs.realpath` + `isInsideRoot`, tope `stat.size` (ej. 10 MB) y reemplazar `indexCache` por LRU acotado (ej. 64 entradas / 64 MB / TTL). |
| B-05 | Gateway | `agentic_gateway/tools/catalog.mjs:96-97` | `isToolEnabled()` ignora `defaultEnabled: false`, exponiendo `edit_file`, `read_code_file`, `doc_*`, `relic_web_search`, `relic_memorize` por defecto a no-admin. | `const local = LOCAL_TOOLS.find(...); return Boolean(local);` | Devolver `local ? Boolean(local.defaultEnabled) : false`, incluir `edit_file`/`read_code_file`/`github_*` en `ADMIN_ONLY_TOOLS` y sincronizar overrides por Redis/CP. |
| B-06 | Gateway | `agentic_gateway/services/chat/ModelPolicyGuard.mjs:281-291` | **Escalada a `admin` mediante JWT sin verificar firma** cuando Control Plane falla o hace timeout. | `const payloadJson = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')); ... if (jwtRole) userRole = String(jwtRole).toLowerCase();` | Eliminar decodificación sin firma; fail-closed (`401`/`503`) si no se puede verificar firma criptográfica o validar con Control Plane. |
| B-07 | Gateway | `services/auth/gatewayKeyVerifier.mjs:69`, `rbacPolicyGuard.mjs:64`, `services/guard/runLedgerService.mjs:10`, `tools/documentSandbox.mjs:22` | Secretos internos hardcoded de fallback en código. | Fallback a `'relic-control-plane-dev-secret-key-change-me'` y `'relic-doc-dev-key'`. | Fallar al arranque (`throw`) en producción si faltan `CONTROL_PLANE_INTERNAL_SECRET` / `DOC_SIGNING_SECRET`. |
| B-08 | Gateway | `routes/router.mjs:67-70`, `adminRoutes.mjs:107-274`, `chatRoutes.mjs:89-101`, `modelsRoutes.mjs:33-159`, `controllers/toolController.mjs:17`, `server.mjs:113` | Rutas operativas/admin/herramientas/cartuchos/memoria **sin autenticación** (`POST /v1/tools/execute` confía en `x-user-id` spoofable; `/v1/relic/memory` global sin aislamiento). | `router.mjs` solo autentica `/v1/*` si viene `X-Relic-Gateway-Key`; `handleCartridgeImportRoute` corre antes de rate-limit y auth. | Autenticación obligatoria por defecto en `/v1/*` (allowlist explícita solo health/descargas firmadas), `admin` en rutas mutantes/operativas y mover `handleCartridgeImportRoute` dentro de `router.mjs`. |
| B-09 | Gateway | `services/connection/requestTopologyDetector.mjs:43-55` + `controllers/connectionController.mjs:10-37` + `services/providers/cloudChatStreamer.mjs:69-85` | Bypass de BYOK local confiando en headers spoofables (`Host`/`Origin`/`X-Forwarded-Host`) y fallback anónimo a credenciales locales del host. | `ensureLocalLoopback()` no revisa `req.socket.remoteAddress`; `cloudChatStreamer` usa `localByokStore` si `!authHeader && (!userId \|\| userId === 'local_device_user')`. | Validar exclusivamente `req.socket.remoteAddress` para loopback y eliminar el fallback anónimo a `localByokStore`. |
| B-10 | Gateway | `tools/namedTools.mjs:60-72, 96-100` + `tools/networkGuard.mjs:25-49, 59-89` + `tools/networkAdminTools.mjs:56-65` | **DNS Rebinding (TOCTOU)** en `ping` y `tcpLatencyProbe` + bloqueo IP incompleto. | Pasa hostname `host` en vez de `guarded.addresses[0]`; `isBlockedIp` omite CGNAT `100.64.0.0/10`, multicast/reservadas (`224/4`, `240/4`) e IPv4-mapped hex (`::ffff:7f00:1`). *(Nota: `spawn(..., { shell: false })` con `--` sí mitiga inyección de flags).* | Pasar IP literal validada `guarded.addresses[0]` a `ping`/`tcpLatencyProbe` y unificar bloqueo IP completo en un solo helper compartido. |
| B-11 | Control Plane | `control_plane/Program.cs:40-45, 215-216` | Secretos con fallback hardcoded y reutilización de `hmacSecret` como `internalSecret` y `masterKey`. | `?? "relic-control-plane-dev-secret-key-change-me"`; `MapServersEndpoints` y `MapSkillsEndpoints` reciben `hmacSecret`. | Fail-closed al arranque si faltan o tienen `< 32` bytes `CONTROL_PLANE_SECRET`, `CONTROL_PLANE_MASTER_KEY`, `CONTROL_PLANE_INTERNAL_SECRET`; separar usos. |
| B-12 | Control Plane | `control_plane/Application/QuotaService.cs:52-89` + `Endpoints/UserEndpoints.cs:53-118` + `Infrastructure/Postgres/PostgresQuotaStore.cs:23-89` | **Race condition TOCTOU de cuotas** (5–10 reqs paralelas gastan de más) + bug que **quema saldo restante** al rechazar + race en primera inserción (`tokens_used` se pisa a `0`) + sin rollover en `TryConsumeTokensAtomic`. | `CheckAndCapQuota` no reserva; `TryConsumeTokensAtomic` fija `sub.TokensUsed = Math.Max(sub.TokensUsed, limit.Value)` al rechazar; `SELECT ... FOR UPDATE` sobre fila inexistente no bloquea. | Implementar **Reserva → Liquidación/Reembolso idempotente** (`INSERT ... ON CONFLICT DO NOTHING` + `UPDATE` condicional atómico + `reference_id` único en `token_ledger`); no alterar `tokens_used` al rechazar. |
| B-13 | Control Plane | `control_plane/Endpoints/UserEndpoints.cs:53-118, 170-175` + `Endpoints/AnalyticsEndpoints.cs:10-44` | `/api/internal/chat-preflight`, `/api/user/quota/consume` y `/api/usage/record` sin `X-Internal-Secret`; tokens negativos no validados en `usage/record`. | Solo exigen JWT de usuario; `AnalyticsService.cs:44-45` no valida `promptTokens >= 0 && completionTokens >= 0`. | Exigir `X-Internal-Secret` en `/api/internal/*` (bloquear en proxy público), mover `consume`/`usage/record` bajo `/api/internal/*` y validar no-negatividad. |
| B-14 | Control Plane | `control_plane/Infrastructure/Redis/RedisRateLimiterMiddleware.cs:9, 28-46, 60-66` | (1) Limita `/api/internal/*` a **120 req/min/IP** (estrangula al gateway a 2 req/s totales). (2) Confía ciegamente en `X-Forwarded-For`. (3) `_memoryCounters` (`ConcurrentDictionary`) **sin TTL ni cota** (OOM si Redis cae). | `path.StartsWith("/api/")` incluye `/api/internal/*`; lee primer IP de `X-Forwarded-For` sin `KnownProxies`; `_memoryCounters` nunca purga. | Eximir rutas S2S autenticadas por `X-Internal-Secret`, configurar `ForwardedHeadersOptions` con `KnownProxies` y reemplazar `_memoryCounters` por `MemoryCache` acotado con expiración. |
| B-15 | QA / Scripts | `scripts/harness_promote_pack.mjs:48` vs `scripts/harness_eval_runner.mjs:121` | **Gate de promoción roto:** un eval fallido (`status: 'fail'`) aprueba la promoción. | `harness_eval_runner.mjs` escribe `'fail'`, pero `harness_promote_pack.mjs` comprueba `if (evalReport.status === 'failed')`. | Validar `if (evalReport.status !== 'pass') throw ...` + comprobar `schema`, `pack_id`, `version` y `sha256` del pack. |
| B-16 | QA / Scripts | `scripts/harness_eval_runner.mjs:81-87` + `scripts/harness_eval/corpus.sample.json:19-36` | `runCase()` no valida `res.ok`/`res.status`; un `500` o `401` vacío aprueba todo el holdout de seguridad/SSRF (que solo usa `must_not_contain`). | Ausencia total de check de status HTTP en `runCase()`. | Exigir `res.ok` (o `expected_status`) y exigir flag `--allow-dry-run` sin emitir `status: 'pass'` promocionable. |

*(Nota: se consolidan los 16 ítems únicos de severidad `Bloqueante` arriba; adicionalmente, la exposición de `docker_proxy` sin red `internal: true` en `vps/docker-compose.yml:105-120` está catalogada como `Crítico` C-10 — subiría a `Bloqueante` si se publica el puerto `2375` o si el contenedor `frontend`/`gateway` es comprometido).*

---

### 3.2 `Crítico` (15 hallazgos)

| ID | Capa | Archivo:Línea | Problema | Evidencia real | Solución concreta |
|---|---|---|---|---|---|
| C-01 | Frontend | `src/components/chat/ActiveProcessBar.tsx:88, 108` | Polling global cada `2s` a `/v1/tools/active` incluso en reposo (`isGenerating === false`) y sin `Authorization`. | `timer = setInterval(poll, 2000);` + `fetch(buildApiUrl('/v1/tools/active'), { cache: 'no-store' })` | Activar solo durante `executing_tool`/`isGenerating`, enviar `Authorization`, añadir backoff en `429`/`503` y `AbortController`. |
| C-02 | Frontend | `src/views/HomeView.tsx:72-80` + `src/views/ChatFeed.tsx:30, 78-90` | Re-render de 200+ mensajes en cada token de streaming y sin virtualización (`created_at: new Date().toISOString()` invalida `React.memo`). | `streamMessages.map((m, idx) => ({ id: 'msg-' + idx, ..., created_at: new Date().toISOString() }))` | Memoizar por mensaje con ID estable, eliminar `.map` recreativo y añadir virtualización (`@tanstack/react-virtual` o `content-visibility: auto`). |
| C-03 | Frontend | `src/services/sessionStorage.ts:17-35` + `src/hooks/chatStreamRunner.ts:64-70` | `QuotaExceededError` silenciado en `localStorage.setItem` + serialización sincrónica de todo el chat cada `3s`. | `catch {}` vacío + `setInterval(() => { saveActiveSessionMessages(...); }, 3000)` | Wrapper `safeSetItem` con eviction LRU ante `QuotaExceededError`, flag `dirty` para evitar writes inútiles y truncado/IndexedDB para historiales largos. |
| C-04 | Frontend | `src/services/controlPlaneAuth.ts:26-83` + `AuthView.tsx:66-67` + `SetupWizardView.tsx:95-96` | Cero sincronización de logout/expiración entre pestañas y escrituras directas a `localStorage` sin `try/catch`. | No existe listener `storage`/`BroadcastChannel` para `sd_cp_token`/`sd_cp_user`. | Listener `storage` + `BroadcastChannel('relic_auth')` en `useAppSessionController` y centralizar en `saveSession()`. |
| C-05 | Gateway | `controllers/chatController.mjs:75-81` | `new ChatOrchestratorService(...)` instanciado en cada request HTTP → **CircuitBreakers siempre en 0**, `_activeDispatches` siempre 0, y **0% hit rate** en las 4 cachés de `ModelPolicyGuard`. | Instanciación dentro de `handleChatCompletion()`. | Instancia singleton en `server.mjs`/`router.mjs` inyectada en `chatRoutes`. |
| C-06 | Gateway | `agentic_gateway/server.mjs` | Sin graceful shutdown (`SIGTERM`/`SIGINT`): no drena SSE, no cierra PG/Redis/MCP ni limpia timers (`setInterval`). | Cero handlers `process.on('SIGTERM' \| 'SIGINT')`. | Handler con timeout de drenado (15s), notificación de cierre a SSE, `mcpClient.stop()`, `sessionModel.close()`, `redis.quit()`, `clearInterval`. |
| C-07 | Gateway | `services/chat/ToolLoopRunner.mjs:326-340` + `SpecialistRunner.mjs:204` | Sin control de admisión / cola acotada hacia el motor C (riesgo de saturación y thrashing KV bajo picos). | `POST` directo al motor C sin semáforo; cola FIFO de `SpecialistRunner` sin cota ni expiración de waiters. | Semáforo de concurrencia + cola acotada según slots `/health`, respondiendo `429`/`503` con `Retry-After`. |
| C-08 | Gateway | `middleware/securityGuard.mjs:19-50, 53-56, 75-79, 140-156` | Rate limit y límite SSE evadibles rotando `X-User-Id`; `rateLimitMemory` unbounded en ráfaga; `acquireStreamSlot` no atómico (expira en 300s/decrementa a -1); fallo inicial Redis bloquea reintentos. | `if (explicitUser) return 'u:' + explicitUser`; `incr` + `expire` separados; `redisInitAttempted = true`. | Usar solo `req.gatewayUser.userId` autenticado o IP de proxy confiable; scripts Lua atómicos en Redis con lease/heartbeat; reconexión exponencial; LRU con tope duro en fallback. |
| C-09 | Gateway | `services/chat/ToolLoopRunner.mjs:243` | `HarnessPackLoader` **no intersecta `connectors_state` real** de Control Plane. | `filterToolsByHarnessPack(this.allTools, { harnessPack, connectorsState: null })` | Consumir `/api/internal/connectors/state` cacheado (invalidado vía Redis pub/sub) e inyectarlo en `filterToolsByHarnessPack`. |
| C-10 | Infra / Docker | `vps/docker-compose.yml:105-120` | `docker_proxy` (`docker.sock:ro`) con tag `:latest` sin fijar y en red bridge compartida con `frontend` y `agentic_gateway`. *(Nota: raíz `docker-compose.yml` no monta `docker.sock`).* | Sin red `internal: true` exclusiva para `docker_proxy` ↔ `control_plane`. | Fijar digest/versión de `docker-socket-proxy` y aislarlo en red dedicada `internal: true` solo con `control_plane`. |
| C-11 | Control Plane | `Application/AuthService.cs:33-49` + `Application/AdminService.cs:114-174` | `AuthenticateToken` no valida `ActiveAccount`; `PatchUser` no incrementa `TokenVersion` ni invalida caché Redis al desactivar/cambiar rol/password. | `return user;` sin `if (!user.ActiveAccount)`; `PatchUser` sin `TokenVersion += 1`. | Validar `user.ActiveAccount` en `AuthenticateToken`, e incrementar `TokenVersion` + invalidar Redis en cambios sensibles de `PatchUser`. |
| C-12 | Control Plane | `Application/AnalyticsService.cs:74, 120, 183` + `PostgresUsageRepository.cs:23-49` | Carga **toda** la tabla `usage_events` en RAM (OOM garantizado con historial grande). | `var allEvents = pgUsage.GetAll();` | Mover agregaciones (`GROUP BY`, filtros por usuario/ventana temporal) a SQL. |
| C-13 | Control Plane | `Application/AuthService.cs:95-118` | `VerifyEmail` hace `users.GetAll()` en RAM y `Register` devuelve `verificationToken` en el JSON `201`. | `var all = _users.GetAll();` y `verificationToken = user.EmailVerificationToken`. | No devolver token en respuesta HTTP; guardar hash + índice parcial y consultar `WHERE email_verification_token = @hash LIMIT 1`. |
| C-14 | DB | `database/01-schema.sql:16` vs `RbacService.cs:15-17` y `InvitationService.cs:67` | Desajuste CHECK constraint `role`: SQL permite `('admin','analyst','user')`, C# valida `('admin','operator','user')` → HTTP 500 (`23514`) al crear/aceptar `'operator'`. | Contradicción literal entre `01-schema.sql` y servicios C#. | Unificar roles (`admin`, `analyst`, `operator`, `user`) en SQL CHECK y servicios. |
| C-15 | DB / Control Plane | `control_plane/Program.cs:56, 127-129` + `database/postgresql.conf:3` + `PostgresSchemaInitializer.cs:15-289` | Pool Npgsql sin configurar (`MaxPoolSize=100` == `max_connections=100`), DDL síncrono al arranque en cada réplica sin advisory lock ni `CONCURRENTLY`, salto de migración `004`, y deriva `01-schema.sql` vs `PostgresSchemaInitializer.cs`. | `NpgsqlDataSource.Create(postgresConn)` con defaults; `CREATE INDEX IF NOT EXISTS` bloqueante; `002_*.sql` referencia columna `plan` inexistente. | Configurar `MinPoolSize`/`MaxPoolSize`/`Timeout`/`CommandTimeout` + PgBouncer, desacoplar migraciones con `pg_advisory_lock` + `schema_migrations` + `CONCURRENTLY`, y reconciliar `01-schema.sql`. |

---

### 3.3 `Alto` (19 hallazgos)

| ID | Capa | Archivo:Línea | Problema | Evidencia real | Solución concreta |
|---|---|---|---|---|---|
| A-01 | Frontend | `src/context/UiModeContext.tsx:7, 13-15, 94` | Modo Simple vs. Avanzado inoperante (`readStoredUiMode()` siempre retorna `'advanced'`, sin `UiModeProvider` ni switch en UI). | `return DEFAULT_UI_MODE;` ignorando `localStorage`. | Leer `localStorage`, montar `UiModeProvider` en `App.tsx` y añadir toggle accesible. |
| A-02 | Frontend | `useToolApproval.ts:11-16`, `ActiveProcessBar.tsx:134`, `ExternalMcpPanel.tsx:31-57`, `useTokenConsumptionTelemetry.ts:8, 53-70` | `fetch` directos sin `Authorization`, sin timeout y sin comprobar `res.ok`. | Headers sin Bearer token; `res.json()` sin validar `res.ok`; errores tragados. | Unificar en cliente HTTP con `authHeaders()`, `AbortSignal.timeout`, check `res.ok` y feedback de error. |
| A-03 | Frontend | `src/user/views/useUserProfile.ts:137` | Exportación local lee `'relic_sessions_backup'` en vez de `'relic_chat_sessions_backup_${userId}'` (siempre `[]`). | Clave distinta a `sessionStorage.ts:13`. | Reutilizar `loadSessionsBackup()` de `sessionStorage.ts`. |
| A-04 | Frontend / Nginx | `frontend/nginx.conf:17-59` + `frontend/index.html:9-13` | Falta CSP y HSTS; Google Fonts externo contradice *«Sin telemetría externa»* / offline. | Solo `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`. | Añadir CSP estricta + HSTS en Nginx y self-hostear fuentes (`@fontsource` o `/public/fonts/`). |
| A-05 | Frontend | `AdminRouterSwitch.tsx:98`, `UserRouterSwitch.tsx:95`, `ArtifactSplitPanel.tsx:113-138` | Falta `ErrorBoundary` por ruta y en `ArtifactSplitPanel`/`SyntaxHighlighter`. | Solo `src/main.tsx:9` envuelve con `ErrorBoundary`. | Envolver routers (`key={currentRoute}`) y `SyntaxHighlighter` en `ErrorBoundary` locales. |
| A-06 | Frontend | `controlPlaneClient.ts:34-47`, `modelsApiClient.ts:28-43`, `relicStreamConnect.ts:84-93` | `503`/timeouts sin mensaje amigable ni backoff; prefijo `[RELIC Gateway Error]` y timeout duplicado. | `res.status === 429 ? ... : 'Error ' + res.status`. | Mapear `502`/`503`/`504`, retry acotado en GET idempotentes, quitar prefijo interno y unificar `AbortController`. |
| A-07 | Frontend | `ArtifactSplitPanel.tsx:27-55`, `RelicFileExplorerModal.tsx:51-88`, `ForcePasswordChangeModal.tsx:50-55`, `Dialog.tsx:37-46` | Falta focus trap, `role="dialog"`/`Esc` en `ArtifactSplitPanel` móvil y `catch` en `clipboard.writeText`. | `Tab` escapa al fondo en 4 modales; promise rejection sin capturar en copia. | Extraer `useFocusTrap` desde `useMobileOffcanvasDrawer.ts`, aplicarlo a los 4 modales y envolver copia en `try/catch`. |
| A-08 | Gateway | `services/chat/environmentGrounding.mjs:193` + `toolCallHelpers.mjs:101-112, 165-173, 192` | **Prefijo Radix KV inestable byte-a-byte**: incluye `Fecha:` UTC, `userRole`/`workspace` y `toolNames` duplicado; `resolveToolProfile` alterna `CHAT_NO_TOOLS`/`AGENT_TOOLS` por regex cada turno; `system` de cliente entra a `stableSystem`. | Rompe KV a medianoche, entre usuarios y a mitad de sesión; mezcla `"Native tool schemas"` con `<tool_call>` XML. | Mover datos dinámicos al mensaje `[Contexto dinámico de sesión]`, fijar `toolProfile` por sesión, no duplicar `toolNames` y aislar `system` de cliente. |
| A-09 | Gateway | `tools/RelicFileExplorerService.mjs:6, 23-31, 136-170` + `tools/namedTools.mjs:208` | `DEFAULT_ADMIN_VPS_ROOTS` incluye `/app` entero; `sanitizeUserId` colisiona (`a.b` == `a@b`); `createFolder` no re-verifica `realpath` tras `mkdir`; `browse` hace `stat` sobre symlinks; **sin cuotas de disco** ni tope de lectura en `readFileTool`. | `isInsideRoot` sí usa `+ path.sep` (OK `/1` vs `/10`), pero faltan checks tras `mkdir` y límites de bytes/cuota. | Re-validar `realpath` + `isInsideRoot`, usar hash/UUID estricto para `userId`, bloquear `.env*` también en ruta directa, imponer límite por archivo (5 MB) y cuota por workspace (100 MB). |
| A-10 | Gateway | `tools/shellExecutor.mjs:38-49, 89`, `codeTools.mjs:32`, `networkAdminTools.mjs:27-28` | Cuando `RELIC_ENABLE_SHELL=true`: `shell: true` y `LEVEL1_READONLY_PATTERNS` auto-ejecuta `cat /app/.env`, `cat /etc/passwd`, `curl http://169.254.169.254/...`. Maps `pending*Approvals` sin cota. | `spawn(command, { cwd, shell: true })` y regex permissive. | Prohibir lectura de rutas sensibles y SSRF en allowlist shell; añadir tope máximo en Maps de aprobación. |
| A-11 | Gateway | `models/SessionModel.mjs:48-52`, `IntentRouter.mjs:214, 221`, `deterministicFallback.mjs:115`, `sessionController.mjs:23-27` | Brechas IDOR internas: `_isOwnedBy` devuelve `true` si `ownerId` vacío; `IntentRouter` y `deterministicFallback` omiten `ownerId`; `ALLOW_UNAUTH_SESSIONS_FOR_TEST=1` acepta `x-user-id`. | Llamadas `sessionStore.get(sessionId)` sin `ownerId`. | Pasar siempre `ownerId`, fail-closed en `_isOwnedBy`, bloquear flag de test si `NODE_ENV=production`. |
| A-12 | Gateway | `services/chat/SseEventEmitter.mjs:82-119, 148-159, 238-246` | Sin backpressure (`res.write` / `'drain'`), buffers `_textBuffer`/`_deltaBuffer` sin tope, duplicación de listeners y sin `'finish'`. | Clientes lentos acumulan chunks en heap hasta OOM. | Respetar backpressure, acotar buffers y limpiar listeners en `done()`/`endSilently()`. |
| A-13 | Gateway | `modelJobManager.mjs:6`, `tokenUsageTracker.mjs:16-17`, `gatewayKeyVerifier.mjs:59`, `rbacPolicyGuard.mjs:54`, `sessionController.mjs:10`, `modelsController.mjs:18`, `SessionModel.mjs:31` | Maps/Objects globales sin LRU ni evicción gradual (`clear()` abrupto causa *thundering herd* contra CP). | `usageByModel`/`usageByUser` y `jobs` nunca se purgan. | Migrar a caché LRU con tope duro + TTL + jitter. |
| A-14 | Gateway | `tokenUsageTracker.mjs:99`, `executors.mjs:442`, `ToolLoopRunner.mjs:331`, `conversationalDispatcher.mjs:181`, `IntentRouter.mjs:142`, `deterministicFallback.mjs:96` | Fetches sin timeout; `clearTimeout` al llegar headers sin **idle timeout** durante SSE; sin circuit breakers para CP/MCP. | Stream colgado retiene slot indefinidamente. | `AbortSignal.timeout` en todos los fetches, idle timeout reset por chunk SSE, circuit breakers hacia CP/MCP. |
| A-15 | Gateway | `services/responseCache.mjs:77`, `models/PostgresSessionStore.mjs:159`, cachés de auth (`10–30s` TTL) | Redis `KEYS *` bloqueante O(N); `new Pool({ connectionString })` sin `max`/timeouts/`pool.on('error')`; **`tokenVersion` no validado** ni invalidado por Redis pub/sub entre réplicas. | Revocación tarda 10–30s y un error idle PG puede tirar Node. | Usar `SCAN`, configurar pool PG + `pool.on('error')`, validar/suscribir invalidación `auth:revoked` vía Redis pub/sub. |
| A-16 | Control Plane | `Endpoints/ServersEndpoints.cs:111-125`, `ServersSnapshotBuilder.cs:88-126, 281-294` vs `frontend/src/services/controlPlaneAdmin.ts:97-107`, `ServerNodesTable.tsx:96`, `useAdminServersView.ts:61` | **Desajustes de contrato JSON en `/admin/servers`**: `POST` envía `host`/`port` pero CP espera `baseUrl`; `nodeToken` se descarta (`createdToken` siempre `null`); `diskUsedGb`, `recordedAt`, `latencyMs`, `timestamp` raíz no coinciden. | `return 'node' in data ? data.node : data;` | Alinear payload/tipos entre `controlPlaneAdmin.ts` y `ServersSnapshotBuilder` (incluyendo `nodeToken` y `timestamp`). |
| A-17 | Control Plane | `ServerMetricsCollector.cs:179-184`, `ServersWebSocketHandler.cs:46-54`, `AuthService.cs:134-135, 234-257`, `PostgresSchemaInitializer.cs:331` | `COUNT(*)` pesado sobre `usage_events` cada `5s`; `/ws/servers` recompone snapshot por cliente cada `2s`; repositorios Npgsql 100% síncronos + `Login` sync-over-async; `ChangePassword` no limpia `auth:me:{id}` en Redis; **password admin bootstrap impresa en stdout**; `Program.cs:34` fallback `AllowAnyOrigin()`; puertos en `0.0.0.0` y contenedor `root` en `.NET 11 preview`. | `Console.WriteLine($"... one-time password: {bootstrapPwd}")`; `LoginAsync().GetAwaiter().GetResult()`; sin `USER` en `Dockerfile`. | Usar `pg_class.reltuples`, cachear `cluster:snapshot` (TTL 3s), migrar hot paths a `async`, helper `BumpTokenVersionAndInvalidateAsync`, eliminar password de stdout, cerrar `AllowAnyOrigin()`, bind `127.0.0.1` + `USER app` + .NET LTS. |
| A-18 | Control Plane | `control_plane/Program.cs:144-150` + `frontend/nginx.conf:17-59` | Faltan CSP/HSTS en Control Plane y Nginx (y `location /v1/` omite cabeceras de seguridad). | Solo `nosniff`, `DENY`/`SAMEORIGIN`, `Referrer-Policy`. | Añadir CSP, HSTS y cabeceras en `/v1/`. |
| A-19 | QA / Scripts | `scripts/harness_promote_pack.mjs:37` | Path traversal con `--pack ../../...` en promoción de harness packs. | `path.resolve(packsDir, packDirRel)` sin verificar contención. | Validar que `path.relative(packsDir, packDir)` no empiece con `..` ni sea absoluto. |

---

### 3.4 `Medio` (16 hallazgos) y `Bajo` (7 hallazgos)

| ID | Sev. | Capa | Archivo:Línea | Problema | Solución concreta |
|---|---|---|---|---|---|
| M-01 | Medio | Frontend | `ChatMessageBubble.tsx:28, 33-41` | `rawToolEvents = ... \|\| []` rompe `useMemo`; `sanitizeStreamingMarkdown` y `parseChatError` sin `useMemo`. | Constante `EMPTY_TOOL_EVENTS` + `useMemo`. |
| M-02 | Medio | Frontend | `chatStreamRunner.ts:122, 139-140` | Al fallar streaming pierde `parts`/`toolEvents` e inserta tag `[RELIC_ERROR:TAG]` en `content`. | Preservar `parts`/`toolEvents` y usar metadato `error?: { kind, message }`. |
| M-03 | Medio | Frontend | `useChatSessions.ts:71` | `not_found` hace `replaceState({}, '', '/new')` en vez de `/user/chat` o `/admin/chat`. | Resolver ruta según rol o callback `onNotFound`. |
| M-04 | Medio | Frontend | `HomeView.tsx:86` + `ChatThreeBackground.tsx:1-290` | Carga eager de Three.js y sin `renderer.forceContextLoss()` en unmount. | `React.lazy` + respetar `prefers-reduced-motion` + `forceContextLoss()`. |
| M-05 | Medio | Frontend | `AuthForm.tsx:36-64`, `AuthView.tsx:180-189`, `ForcePasswordChangeModal.tsx:78-123` | `minLength` inconsistente (4 vs 8 vs 12), `<label>` sin `htmlFor`/`id`, errores sin `role="alert"`. | Unificar política (mín. 8–12 en registro/cambio; sin `minLength` restrictivo en login) y corregir ARIA. |
| M-06 | Medio | Frontend | `UserConfigView.tsx:16-153`, `UserModule.tsx:124`, `SetupWizardView.tsx:183` | Tokens legacy (`bg-canvas`, `border-white/10`), `font-mono` global en `UserModule`, bajo contraste en `SetupWizardView` (`bg-relic-ok text-relic-text`). | Migrar a tokens `relic-*`, `font-sans`, `text-relic-accent-fg` + `disabled={!completedUser}`. |
| M-07 | Medio | Frontend | `ToolExecutionCard.tsx:44` + `ChatErrorAlert.tsx:115, 125` + `useModels.ts:86-104` | `needsFolderConfig` acoplado a string en español; `bg-orange-950/30` crudo; 12 `window.confirm` y `finally` duplicado en `useModels`. | Retornar código `FOLDER_NOT_CONFIGURED`, usar tokens `relic-warn`/`danger` y reemplazar `window.confirm` por `Dialog`. |
| M-08 | Gateway | `routes/chatRoutes.mjs:159`, `tools/renderers/index.mjs:39`, `relic_mcp/.../server.rs:100`, `tools.rs:212-238` | `fs.readFile` carga docs enteros en RAM; render síncrono bloquea event loop; timeout MCP se evalúa tras ejecutar; `handle_web_search` stub / `handle_memorize` no persiste. | Usar `createReadStream`, Worker/proceso con kill timeout real y alinear/documentar tools Rust. |
| M-09 | Gateway | `SkillSeederAndLoader.mjs:144-213`, `server.mjs:89`, `adminRoutes.mjs:75`, `ToolLoopRunner.mjs:108-127, 338, 539`, `SpecialistRunner.mjs:517`, `RuntimeTargetManager.mjs:752` | Sin invalidación cross-replica de skills; `/v1/tools` duplica nombres; race en rotación NDJSON; listener `abort` acumulado por iteración; falta `userRole` en fallback cloud→local; `JSON.stringify` no estable; `activateCloud` sin filtro anti-SSRF si `allowedRemoteHosts` vacío. | Pub/sub Redis de skills, deduplicar `/v1/tools`, serializar NDJSON, limpiar listener en `finally`, pasar `userRole`, `stableStringify` y anti-SSRF en `activateCloud`. |
| M-10 | Gateway | `mcpClient.mjs:113`, `views/jsonView.mjs:32-38`, `modelsController.mjs:490`, `utils/httpBodyParser.mjs:80` | `mcpClient` loguea línea JSON-RPC cruda y no cierra `rl`; CORS `*` sin `X-Relic-Gateway-Key`; `raw += chunk` corrompe UTF-8 multibyte. | Redactar logs, cerrar `rl`, CORS estricto + `headersSent`, acumular `Buffer[]` + `Buffer.concat`. |
| M-11 | Control Plane | `AdminEndpoints.cs:86-93`, `BackupService.cs:96-98`, `SkillsEndpoints.cs:117-137`, `PostgresSkillRepository.cs:139-163` | `PUT /api/admin/models/policy` y `BackupService.Restore` no invalidan `models:policy` (y Restore sin tx); `connectors_state` sin `/api/internal/connectors/state`, sin validación de `id` ni caché. | Invalidar caché, tx única en Restore, crear endpoint interno S2S con regex `^[a-z0-9_.-]{1,80}$`. |
| M-12 | Control Plane | `Program.cs`, `ServersEndpoints.cs:17-31`, `AdminEndpoints.cs:206` | Sin logs JSON estructurados ni `correlation_id`; `ex.Message` expuesto en 500; health en `/health` y `/ready` (en vez de `/health/live` y `/health/ready`, `/ready` con `CancellationToken.None`); `audit_logs` guarda email raw. | `AddJsonConsole()` + middleware `X-Correlation-Id`, alias `/health/live` y `/health/ready` con timeout 2s, enmascarar excepciones 5xx. |
| M-13 | DB / Infra | `database/01-schema.sql`, `docker-compose.yml:162`, `vps/docker-compose.yml:99` | Índices duplicados (`idx_audit_created` vs `idx_audit_logs_timestamp`; `idx_user_invitations_token_hash`); faltan `(LOWER(email))`, `(LOWER(name))`, `server_nodes.token_hash`, `pg_trgm` para `ILIKE`; `redis-cli -a` expone password en cmdline; sin límites CPU/RAM en compose. | Eliminar duplicados, crear índices faltantes `CONCURRENTLY`, usar `REDISCLI_AUTH` y definir `mem_limit`/`cpus`. |
| M-14 | QA / Tests | `frontend/src/tests/markdown_and_sessions.test.mjs:46` | Puerto erróneo (`:4000` en vez de `:3001`) y `t.skip()` silencioso dando falso verde. | Usar `process.env.GATEWAY_URL \|\| 'http://127.0.0.1:3001'` y separar test de integración. |
| M-15 | QA / Tests | `frontend/tests_e2e/test_live_chat.py:1-46` | Python suelto fuera de `package.json`/CI, sin login/`storageState`, `time.sleep(1)` flaky, sin `try/finally` browser close, sin check de errores de consola/red, aserta strings literales. | Reemplazar por suite `@playwright/test` TS (ver sección 4). |
| M-16 | CI | `.github/workflows/ci_quality_gate.yml:1-53` | CI omite `frontend` (`tsc`, test, build), `control_plane` (`dotnet build`), E2E y usa `node-version: '20'` (incompatible con `--experimental-strip-types`, Docker usa `node:22`). | Subir a Node `22` y añadir jobs de frontend, control_plane y E2E. |
| B-17 (Bajo) | Higiene Git | `control_plane/bin/`, `control_plane/obj/` | Artefactos de compilación `.NET` trackeados en git (`git status` se ensucia con cada `dotnet build`). | Añadir `control_plane/bin/` y `control_plane/obj/` a `.gitignore` y quitar del índice con `git rm -r --cached` (en fase aprobada). |
| B-18 (Bajo) | Frontend | `ArtifactCard.tsx:21`, `ChatFeed.tsx:111`, `AuthView.tsx:125`, `HomePageSections.tsx:157`, `markdown_and_sessions.test.mjs:10-18`, `vite.config.ts:41-43` | Clases CSS duplicadas, divs decorativos vacíos, test espejo desincronizado de `markdownSanitizer.ts`, chunk muerto `vendor-monaco`. | Limpiar clases/divs/chunk muerto e importar módulo real en test. |
| B-19 (Bajo) | Gateway | `tests/namedToolsAndLoop.test.mjs:115, 120, 266-605` | Duplicación literal (líneas 352–605 copian 189–350), `>= 11` acoplado al bug `isToolEnabled`, DNS real a `8.8.8.8`, `setToolEnabled` sin `try/finally`, sin mocks de CP. | Deduplicar, mockear DNS/CP, usar `try/finally` y ajustar conteo tras corregir `catalog.mjs`. |
| B-20 (Bajo) | Control Plane | `AdminService.cs:62, 167`, `SetupService.cs:63-68`, `PostgresSkillRepository.cs:75-136`, `DockerStatsService.cs:76-77` | Longitud mínima inconsistente de contraseña (6 vs 8 vs 12); `SetupService` no valida longitud mínima de secretos externos; `UpdateSkillOrOverride` sin tx; truncamiento de ID en `SeedDefaultSkills`; `DockerStatsService` sin `SemaphoreSlim(8)`. | Unificar política, tx única, hash en slug largo y `SemaphoreSlim(8)`. |
| B-21 (Bajo) | QA / Scripts | `scripts/smoke_w4_product.mjs:18, 139-144` | `clearTimeout(t)` no corre si `fetch` lanza; `SMOKE_INSECURE_TLS=1` desactiva TLS global; cobertura parcial. | Usar `AbortSignal.timeout(TIMEOUT_MS)` y ampliar smoke. |
| B-22 (Bajo) | Infra | `agentic_gateway/Dockerfile:22` | `RUN npm install --omit=dev \|\| true` oculta fallos reales de dependencias en imagen prod. | Usar `RUN npm ci --omit=dev` sin `\|\| true`. |
| B-23 (Bajo) | Infra / Frontend | `docker-compose.yml`, `vps/docker-compose.yml`, UI global | Faltan `healthcheck:` en `control_plane`, `agentic_gateway`, `frontend`; solo `1` `data-testid` en toda la UI; `tests/` de gateway con 3 fallos reales (`hybrid_integration.test.mjs:48, 72` y `toolloopTelemetry.test.mjs:84`). | Añadir healthchecks, catálogo `data-testid` y corregir las 3 aserciones fallidas tras instalar deps. |

---

## 4. Plan de QA (Playwright + Carga y Estrés `k6` / `autocannon`)

### 4.1 Suite E2E con `@playwright/test` (TS) en `frontend/tests_e2e/`
- **Proyectos:** `desktop-chromium` (`1280×800`, `1440×900`) y `mobile-chromium` (`390×844`), `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`.
- **Cobertura obligatoria:**
  1. **Arranque, login, hidratación optimista y rutas legacy:** `/home` en frío sin flash `/admin`, login inválido `401` / válido `user` y `admin`, `ForcePasswordChangeModal`, recarga con token válido + banner offline `503`, redirecciones `/plans`, `/versions`, `/admin/versions` → `/home`, `/?c=abc` por rol, bloqueo `/admin/*` a `user`.
  2. **Chat en vivo:** streaming SSE incremental (auto-cierre ```` ``` ````), Markdown GFM + KaTeX sin `.katex-error` + syntax highlight + copia, **2 artefactos consecutivos con el mismo nombre (`contar.py`) en mensajes distintos sin colisión**, cancelación `AbortController` (sin chunks tardíos), degradación `429` (`Retry-After`) / `503` / timeout preservando borrador.
  3. **Flujo agéntico con herramientas básicas:** eventos `tool_start`/`tool_end` (red, archivo, documento) con aviso discreto y resultado colapsable; **payloads XSS** (`<img onerror>`, `<script>`, `javascript:`, `data:text/html`) verificando `window.__xss === undefined`; sandbox traversal (`../../etc/passwd`) y SSRF (`169.254.169.254`) rechazados limpiamente sin fugar rutas/secretos.
  4. **Vistas clave:** `RelicFileExplorerModal` (navegación, breadcrumb, preview, rechazo `..`, `Esc` + focus restore), catálogo de modelos, `/admin/servers` (snapshot + WS `/ws/servers` + nodo offline), `/admin/connectors`, `/admin/skills`, `/admin/users` (cuotas y confirmación con `Dialog`).
  5. **Visual, consola/red y teclado:** *screenshots* de regresión desktop + móvil (`scrollWidth <= clientWidth`), fixture global fallando ante `pageerror` / `console.error` / HTTP `>= 400` inesperado, navegación `Tab`/`Shift+Tab`/`Enter`/`Esc` y focus trap.
  6. **Resiliencia cliente:** sincronización entre 2 pestañas (logout / `401`) y simulación de `QuotaExceededError` en `localStorage`.
- **Fixtures y selectores:** `auth.fixture.ts`, `network.fixture.ts`, `test-data.ts` + catálogo de `data-testid` (`auth-*`, `chat-*`, `tool-*`, `artifact-*`, `file-explorer-*`, `model-*`, `admin-*`) y roles ARIA (`role="dialog" aria-modal="true"`, `aria-live="polite"`, `aria-label`).

### 4.2 Pruebas de Carga y Estrés (`k6` principal + `autocannon` auxiliar)
- **Perfiles:** warm-up `1m` → `50 VUs` (`5m`) → `200 VUs` (`5m`) → pico `1.000 VUs` (`3m`) → cooldown `2m` + **soak test `30–60m` a `200 VUs`**.
- **Escenarios:**
  1. **Login + `/api/internal/chat-preflight` (y ráfaga de cuota):** medir tanto con rate limit real (`429` + `Retry-After`) como con token S2S interno exento; lanzar **10–20 reqs paralelas** del mismo usuario (`limit=1000`, `used=600`) verificando **consumo final ≤ `token_limit`**.
  2. **`/v1/bootstrap` y lecturas calientes:** `/v1/models`, `/api/models/available`, `/api/skills`, `/api/connectors/state`, `/api/users/me` (directo y vía Nginx).
  3. **Streams SSE concurrentes (`50`, `200`, `1.000`):** con mock upstream para aislar gateway/CP; clientes lentos (backpressure) y **desconexiones abruptas** (verificar liberación de AbortController, slots y FDs).
  4. **`/admin/servers` + degradación controlada del motor C:** polling + `/ws/servers` concurrentes (validar ticket de un solo uso) mientras motor C simula latencia `15–30s` o `503`.
- **SLOs objetivo:**
  - Lecturas calientes / preflight: `50 VUs` `p50<40ms p95<120ms p99<250ms` · `200 VUs` `p50<80ms p95<250ms p99<500ms` · `1.000 VUs` `p50<200ms p95<600ms p99<1.2s`.
  - Tasa de error `5xx`: **`0%`** en los 3 niveles (solo `429`/`503` controlados).
  - Memoria RSS/Heap Node y .NET: **0 crecimiento monótono** en soak `60m`. FDs vuelven a baseline `±5%` tras cortar SSE. Pool PG `< 30% / < 70% / sin agotamiento`.

---

## 5. Plan de Ejecución por Fases (Cero Colisiones de Archivos)

### Fase 1 — Cierre de `Bloqueantes` de Seguridad, Cuotas y Gates
*Prioridad máxima: elimina todo riesgo de compromiso, escalada de privilegios, SSRF, fuga de secretos y gasto ilimitado de cuota antes de cualquier demo o carga.*
- **Propiedad exclusiva:**
  - **Subagente A (Gateway Seguridad/Herramientas):** `agentic_gateway/tools/executors.mjs`, `githubTools.mjs`, `docTools.mjs`, `catalog.mjs`, `namedTools.mjs`, `networkGuard.mjs`, `networkAdminTools.mjs`, `documentSandbox.mjs`, `schemas/networkWebTools.mjs`, `relic_mcp/crates/relic_mcp/src/tools.rs`, `services/chat/ModelPolicyGuard.mjs`, `services/auth/gatewayKeyVerifier.mjs`, `services/auth/rbacPolicyGuard.mjs`, `services/guard/runLedgerService.mjs`.
  - **Subagente B (Gateway Rutas/Auth):** `agentic_gateway/server.mjs`, `routes/router.mjs`, `routes/adminRoutes.mjs`, `routes/chatRoutes.mjs`, `routes/modelsRoutes.mjs`, `controllers/toolController.mjs`, `controllers/connectionController.mjs`, `services/connection/requestTopologyDetector.mjs`, `services/providers/cloudChatStreamer.mjs`.
  - **Subagente C (Control Plane + Gates):** `control_plane/Program.cs`, `Application/QuotaService.cs`, `Infrastructure/Postgres/PostgresQuotaStore.cs`, `Endpoints/UserEndpoints.cs`, `Endpoints/AnalyticsEndpoints.cs`, `Infrastructure/Redis/RedisRateLimiterMiddleware.cs`, `scripts/harness_promote_pack.mjs`, `scripts/harness_eval_runner.mjs`, `scripts/harness_eval/corpus.sample.json`.
- **Qué demostraremos que mejoró:** Pruebas unitarias/integración prueban rechazo `403`/`401` ante path traversal, symlinks, SSRF/DNS rebinding, JWT sin firma y rutas sin auth; 10 peticiones paralelas nunca exceden `token_limit`; `harness_promote_pack` rechaza `status: 'fail'`.
- **Riesgo de ineficiencia:** Over-locking si la reserva de cuota bloquea `subscriptions` durante toda la inferencia (mitigar: transacción corta solo para reservar, liberar lock antes de llamar upstream, liquidar al final).
- **Compuerta:** `node --test` (100% pass en casos de seguridad), `cargo test` (`relic_mcp`), `dotnet build` + nuevos tests de concurrencia de cuota, y verificación estática de cero fallbacks de secretos.

### Fase 2 — Resiliencia de Producción, Escala, Postgres, Docker y Radix KV
*Lleva el stack a comportamiento estable con 200–1.000 usuarios concurrentes.*
- **Propiedad exclusiva:**
  - **Subagente A (Gateway Concurrencia/Memoria):** `controllers/chatController.mjs`, `middleware/securityGuard.mjs`, `services/chat/SseEventEmitter.mjs`, `services/chat/ToolLoopRunner.mjs`, `services/chat/SpecialistRunner.mjs`, `services/chat/environmentGrounding.mjs`, `services/chat/toolCallHelpers.mjs`, `services/responseCache.mjs`, `models/PostgresSessionStore.mjs`, `models/SessionModel.mjs`, `services/chat/IntentRouter.mjs`, `services/chat/deterministicFallback.mjs`, `controllers/sessionController.mjs`, `services/models/modelJobManager.mjs`, `services/tokenUsageTracker.mjs`, `tools/RelicFileExplorerService.mjs`, `tools/shellExecutor.mjs`, `utils/httpBodyParser.mjs`, `views/jsonView.mjs`, `mcpClient.mjs`.
  - **Subagente B (Control Plane + DB + Infra):** `Application/AuthService.cs`, `AdminService.cs`, `AnalyticsService.cs`, `BackupService.cs`, `Infrastructure/HmacTokenService.cs`, `Infrastructure/Redis/ServerMetricsCollector.cs`, `Endpoints/ServersEndpoints.cs`, `ServersSnapshotBuilder.cs`, `ServersWebSocketHandler.cs`, `AdminEndpoints.cs`, `SkillsEndpoints.cs`, `Infrastructure/Postgres/PostgresSchemaInitializer.cs`, `PostgresUsageRepository.cs`, `PostgresUserRepository.cs`, `PostgresSkillRepository.cs`, `Infrastructure/Docker/DockerStatsService.cs`, `database/01-schema.sql`, `database/postgresql.conf`, `docker-compose.yml`, `vps/docker-compose.yml`, `control_plane/Dockerfile`, `agentic_gateway/Dockerfile`.
- **Qué demostraremos que mejoró:** Singleton `ChatOrchestratorService` reactiva CircuitBreakers y hit-rate de caché; `SIGTERM` drena sin pérdida; prefijo Radix KV idéntico byte-a-byte entre turnos/días; `connectors_state` real intersecta herramientas; `/admin/servers` usa snapshot cacheado + `reltuples`; `docker_proxy` aislado en red `internal: true`.
- **Riesgo de ineficiencia:** Mantener `toolProfile` fijo por sesión podría enviar esquemas de herramientas cuando el usuario solo saluda (mitigar: medir delta de tokens prefill vs. ahorro de KV hit rate en evaluación real).
- **Compuerta:** Tests gateway sin fugas ni `KEYS *`, `dotnet build` limpio, prueba de prefijo Radix KV estable byte-a-byte, `k6` preliminar (50 → 200 VUs) con 0% `5xx`.

### Fase 3 — Frontend: Resiliencia, Contratos, Copy «Mostrar, no decir», Accesibilidad y `data-testid`
*Calidad visual, fluidez en chats de 200+ mensajes y experiencia ejecutiva.*
- **Propiedad exclusiva:**
  - **Subagente A (Chat/Resiliencia/Estado):** `frontend/src/components/chat/ActiveProcessBar.tsx`, `ChatMessageBubble.tsx`, `ChatMarkdownRenderer.tsx`, `ChatErrorAlert.tsx`, `ToolExecutionCard.tsx`, `toolExecutionFormatters.ts`, `SandboxFeedbackCard.tsx`, `useToolApproval.ts`, `views/HomeView.tsx`, `views/ChatFeed.tsx`, `services/sessionStorage.ts`, `hooks/chatStreamRunner.ts`, `hooks/useChatSessions.ts`, `services/controlPlaneAuth.ts`, `services/controlPlaneClient.ts`, `services/modelsApiClient.ts`, `services/relicStreamConnect.ts`, `context/UiModeContext.tsx`, `App.tsx`.
  - **Subagente B (Contratos Admin/Modales/Estilos/Nginx):** `frontend/src/services/controlPlaneAdmin.ts`, `controlPlaneServerTypes.ts`, `admin/views/sections/servers/ServerNodesTable.tsx`, `serviceConsumptionBreakdownBuilder.ts`, `components/artifacts/ArtifactSplitPanel.tsx`, `ArtifactCard.tsx`, `components/fs/RelicFileExplorerModal.tsx`, `components/ui/Dialog.tsx`, `home/AuthView.tsx`, `AuthForm.tsx`, `HomeHeroPreview.tsx`, `HomePageSections.tsx`, `home/setup/SetupWizardView.tsx`, `ForcePasswordChangeModal.tsx`, `user/UserModule.tsx`, `user/views/UserConfigView.tsx`, `user/views/useUserProfile.ts`, `admin/AdminRouterSwitch.tsx`, `user/UserRouterSwitch.tsx`, `hooks/useModels.ts`, `config/routeConfig.ts`, `frontend/index.html`, `frontend/vite.config.ts`, `frontend/nginx.conf`.
- **Qué demostraremos que mejoró:** Polling 0 en reposo, render fluido en 200+ mensajes, `QuotaExceededError` controlado, logout sincronizado entre pestañas, CSP/HSTS + fuentes locales, `ErrorBoundary` por ruta/artefacto, `nodeToken` visible al crear nodo en `/admin/servers`, copy sobrio y `data-testid` en toda la UI.
- **Riesgo de ineficiencia:** Virtualizar mensajes con alturas variables (Markdown/KaTeX/artefactos) puede causar saltos de scroll durante streaming (mitigar: empezar con memoización estricta + `content-visibility: auto`, medir frame-time, y usar `@tanstack/react-virtual` solo si supera presupuesto).
- **Compuerta:** `tsc --noEmit`, `npm test`, `npm run build` (medir tamaño real de `vendor-syntax` y chunk principal), revisión visual desktop + móvil.

### Fase 4 — Automatización QA (Playwright + `k6` + CI + Limpieza de Tests)
- **Propiedad exclusiva:** `frontend/tests_e2e/**`, `frontend/src/tests/markdown_and_sessions.test.mjs`, `agentic_gateway/tests/namedToolsAndLoop.test.mjs`, `agentic_gateway/tests/hybrid_integration.test.mjs`, `agentic_gateway/tests/toolloopTelemetry.test.mjs`, `scripts/smoke_w4_product.mjs`, `scripts/load/**`, `.github/workflows/ci_quality_gate.yml`, `.gitignore`.
- **Qué demostraremos que mejoró:** Suite Playwright E2E 100% verde (3 corridas sin flakiness), reporte `k6` (`50`/`200`/`1.000` VUs + soak `60m`) cumpliendo SLOs y 0 fugas, CI cubriendo frontend + control_plane + gateway + rust MCP con Node 22.
- **Riesgo de ineficiencia:** E2E contra motor C real es lento/no determinista en CI (mitigar: mock SSE determinista por defecto en CI + suite `@live` separada).
- **Compuerta final:** `0` hallazgos `Bloqueante`, `0` errores `5xx` bajo carga, screenshots aprobados, `git status` limpio (sin `bin/`/`obj/` trackeados).

---

## 6. Lista de Permisos Requeridos Antes de Arrancar la Fase 1

Por favor confirma explícitamente cuáles de estas acciones apruebas:
1. **Edición de archivos de código** en `Simple_Domain/` (iniciando por **Fase 1: Bloqueantes**).
2. **Instalación de dependencias de proyecto en host** (`npm ci` en `frontend/` y `agentic_gateway/` para poder correr `tsc`, `vite build` y los 9 tests que requieren `pg`).
3. **Instalación de `@playwright/test` y navegador Chromium** (`npm i -D @playwright/test` + `npx playwright install chromium` en `frontend/`).
4. **Instalación de `k6`** (o `autocannon`) para las pruebas de carga `50`/`200`/`1.000` VUs.
5. **Arranque / reconstrucción de Docker Desktop y contenedores** (`docker compose up --build`) para ejecutar pruebas E2E, de carga y smoke contra el stack completo.
6. **Limpieza opcional de git:** añadir `control_plane/bin/` y `control_plane/obj/` a `.gitignore` y quitarlos del índice (`git rm -r --cached`).

> **Detenido en Fase 0.** No se editará ningún archivo ni se instalará ninguna dependencia hasta recibir tu aprobación explícita.
