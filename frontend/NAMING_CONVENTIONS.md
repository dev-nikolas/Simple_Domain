# Convención de nombres (frontend)

## Regla base

- **`RELIC`**: marca visible del producto y nombre del motor/runtime (logo, copy UI, nombre del engine). Usarlo solo cuando se refiere a la marca o al motor real.
- **Nombres técnicos neutros**: para código frontend usar nombres por dominio/responsabilidad (`chat`, `sessions`, `models`, `controlPlane`, `auth`, `settings`), no prefijar todo con `relic*`.

## Frontend

- Componentes React: `PascalCase` por responsabilidad (`UserMenuPopover`, `FileExplorerModal`).
- Hooks: `useXxx` (`useChat`, `useRouter`).
- Servicios HTTP: `<dominio>Api.ts` / cliente por dominio; almacenamiento local: `<dominio>Storage.ts`; mapeos: `<dominio>Mappers.ts`.
- Tipos: `types/<dominio>.ts` (`chat.ts`, `models.ts`, `controlPlane.ts`), evitar tipos genéricos nombrados por marca.
- Constantes de marca UI: centralizar nombre/logo en un punto único cuando se haga refactor de branding.

## Backend / capas

- Gateway/Control Plane/DB: mantener nombres de contrato existentes; reservar `model(s)` para modelos IA y `store/repository/record` para persistencia.
- Nuevos endpoints/campos internos: preferir nombres neutros y consistentes (`snake_case` en DB/JSON C#, `camelCase` en TS).

## No renombrar sin migración

Estos identificadores son contratos sensibles (rompen sesión, clientes o datos si se cambian a pelo):

- localStorage: `sd_cp_token`, `sd_cp_user`, `simple_domain_user`, `relic_local_mode`, `relic_ui_mode`, `relic_dev_mode`, `relic_pending_conversation_id`.
- Eventos de ventana: `relic:modal-open`, `relic:modal-close`, `relic:ui-mode-change`.
- Rutas/API activas: `/v1/*` del gateway, `/api/*` y `/ws/servers` del control plane.
- Campos/DB: `enableRelicAgent` / `enable_relic_agent`, contratos de modelos/políticas y tablas/columnas existentes.
- Nombres de herramientas/protocolo: `relic_web_search`, `relic_memorize`.

Para cambiarlos: usar migración dual (leer/escribir nuevo+legacy), compatibilidad temporal y retiro por etapa.
