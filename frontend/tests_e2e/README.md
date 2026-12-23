# Suite E2E Playwright (`@playwright/test`)

Esta carpeta aloja la suite End-to-End de `Simple_Domain/frontend` basada en `@playwright/test`.
El antiguo script legacy `test_live_chat.py` fue retirado y sustituido por los specs tipados en `specs/` con soporte para proyectos `desktop-chromium` (`1280×800`), `desktop-wide` (`1440×900`) y `mobile-chromium` (`390×844`).

## Estructura

- `../playwright.config.ts` — Configuración multi-viewport, artefactos en fallo (`trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`) y filtrado `@mock` / `@live`.
- `fixtures/auth.fixture.ts` — Generador de JWT sintético con expiración futura, `seedSession`, `buildStorageState` y mocks de autenticación / shell de app.
- `fixtures/network.fixture.ts` — Fixture automático que falla ante `pageerror`, `console.error` o respuestas HTTP `>= 400` no permitidas, más helpers SSE (`streamChunks`, `emitToolCall`, `inject429`, `inject503`, `delayAndAbort`).
- `fixtures/test-data.ts` — Payloads GFM, KaTeX, dos artefactos `contar.py` en mensajes distintos, payloads XSS, simulaciones de herramientas y respuestas de administración.
- `specs/` — Specs E2E organizados por dominio:
  - `auth_and_routing.spec.ts`
  - `chat_streaming_and_artifacts.spec.ts`
  - `agentic_tools_and_security.spec.ts`
  - `views_and_admin.spec.ts`
  - `resilience_and_a11y.spec.ts`

## Comandos de ejecución

> Nota: `@playwright/test` debe instalarse en un entorno de CI o desarrollo antes de ejecutar los specs.

```bash
# Modo determinista con mocks (por defecto excluye @live)
npx playwright test --grep @mock

# Solo un proyecto o viewport concreto
npx playwright test --project=mobile-chromium --grep @mock

# Modo contra stack/motor real
E2E_LIVE=1 E2E_BASE_URL=http://127.0.0.1:5173 npx playwright test --grep @live
```

## Notas de selectores y testabilidad pendientes

- **`CommandInput` borrador tras error de red:** Al enviar, `CommandInput.tsx` limpia inmediatamente el `textarea` (`chat-input`) antes de esperar la respuesta SSE. Los specs validan que el mensaje enviado permanezca visible en `chat-message-user` y que el aviso `[role="alert"][data-error-kind]` se muestre. Si se desea restaurar automáticamente el texto al `textarea` ante `429`/`503`/timeout, requiere ajuste en el flujo de envío del frontend.
- **Selectores opcionales recomendados:**
  - `data-testid="register-server-token"` en `RegisterServerTokenResult.tsx` para verificar el `nodeToken` de forma más precisa.
  - `data-testid="offline-server-banner"` en el banner offline de `App.tsx`.
  - `data-testid="artifact-tab"` en los botones de pestaña de `ArtifactSplitPanel.tsx`.
  - `data-testid="register-server-modal"` en `RegisterServerModal.tsx` (actualmente no tiene `role="dialog"`).
- El script Python existente `test_ui.py` permanece temporalmente como referencia legacy hasta completar la transición total en CI.
