import type { Page } from '@playwright/test';
import {
  test,
  expect,
  delayAndAbort,
  formatSseEvent,
  inject429,
  inject503,
  streamChunks,
} from '../fixtures/network.fixture.ts';
import {
  TEST_USERS,
  mockAppShellEndpoints,
  mockAuthEndpoints,
  seedSession,
} from '../fixtures/auth.fixture.ts';
import {
  ARTIFACT_CONTAR_V1,
  ARTIFACT_CONTAR_V2,
  KATEX_VALID_PAYLOAD,
  MARKDOWN_GFM_PAYLOAD,
} from '../fixtures/test-data.ts';

async function openAuthenticatedChat(page: Page) {
  await seedSession(page, TEST_USERS.user);
  await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
  await mockAppShellEndpoints(page);
  await page.goto('/user/chat');
  await expect(page.getByTestId('chat-input')).toBeVisible();
}

test.describe('Chat streaming, Markdown, KaTeX y artefactos @mock', () => {
  test('renderiza streaming SSE incremental con Markdown GFM, KaTeX válido y botón copiar', async ({ page }) => {
    await openAuthenticatedChat(page);

    const chunks = [
      MARKDOWN_GFM_PAYLOAD.slice(0, 60),
      MARKDOWN_GFM_PAYLOAD.slice(60),
      '\n\n',
      KATEX_VALID_PAYLOAD,
    ];
    await streamChunks(page, '**/v1/chat/completions', chunks, { once: true });

    await page.getByTestId('chat-input').fill('Muéstrame GFM y KaTeX');
    await page.getByTestId('chat-send-btn').click();

    await expect(page.getByTestId('chat-message-user').last()).toContainText('Muéstrame GFM y KaTeX');

    const assistantMsg = page.getByTestId('chat-message-assistant').last();
    await expect(assistantMsg).toContainText('Resumen de verificación');
    await expect(assistantMsg.locator('table')).toBeVisible();
    await expect(assistantMsg.locator('blockquote')).toContainText('Nota técnica');
    await expect(assistantMsg.locator('.katex').first()).toBeVisible();
    await expect(assistantMsg.locator('.katex-error')).toHaveCount(0);

    const copyBtn = assistantMsg.getByRole('button', { name: /Copiar código bash/i });
    await expect(copyBtn).toBeVisible();
  });

  test('aisla dos artefactos consecutivos con el mismo nombre (contar.py) en mensajes distintos', async ({ page }) => {
    await openAuthenticatedChat(page);

    await streamChunks(page, '**/v1/chat/completions', [ARTIFACT_CONTAR_V1], { once: true });
    await page.getByTestId('chat-input').fill('Crea la versión 1 de contar.py');
    await page.getByTestId('chat-send-btn').click();

    const cards = page.getByTestId('artifact-card');
    await expect(cards).toHaveCount(1);
    await expect(cards.nth(0)).toContainText(/Contar/i);

    await streamChunks(page, '**/v1/chat/completions', [ARTIFACT_CONTAR_V2], { once: true });
    await page.getByTestId('chat-input').fill('Ahora crea la versión 2 de contar.py');
    await page.getByTestId('chat-send-btn').click();

    await expect(cards).toHaveCount(2);

    await cards.nth(0).click();
    const panel = page.getByTestId('artifact-panel');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('"v1"');

    // En móvil el panel ocupa toda la pantalla; cerrarlo antes de abrir la segunda tarjeta.
    const viewport = page.viewportSize();
    if (viewport && viewport.width < 1024) {
      await page.getByTestId('artifact-panel-close').click();
      await expect(panel).toBeHidden();
    }

    await cards.nth(1).click();
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('"v2"');

    await page.getByTestId('artifact-panel-close').click();
    await expect(panel).toBeHidden();
  });

  test('permite cancelar un stream en curso con chat-stop-btn sin aceptar chunks tardíos', async ({ page }) => {
    await openAuthenticatedChat(page);

    let releaseLateChunk!: () => void;
    const lateChunkGate = new Promise<void>((resolve) => {
      releaseLateChunk = resolve;
    });
    let markRequestReceived!: () => void;
    const requestReceived = new Promise<void>((resolve) => {
      markRequestReceived = resolve;
    });

    await page.route('**/v1/chat/completions', async (route) => {
      markRequestReceived();
      await lateChunkGate;
      try {
        await route.fulfill({
          status: 200,
          contentType: 'text/event-stream; charset=utf-8',
          body:
            formatSseEvent('state', { state: 'generating' }) +
            formatSseEvent('text', { delta: 'CHUNK_TARDIO_NO_DEBE_APARECER' }) +
            formatSseEvent('done', '[DONE]'),
        });
      } catch {
        // Petición cancelada por AbortController del cliente
      }
    }, { times: 1 });

    await page.getByTestId('chat-input').fill('Genera una respuesta larga');
    await page.getByTestId('chat-send-btn').click();
    await requestReceived;

    const stopBtn = page.getByTestId('chat-stop-btn');
    await expect(stopBtn).toBeVisible();
    await stopBtn.click();

    await expect(page.getByTestId('chat-send-btn')).toBeVisible();
    // Entregar el chunk tardío estrictamente después de abortar.
    releaseLateChunk();
    await page.waitForTimeout(400);
    await expect(page.locator('body')).not.toContainText('CHUNK_TARDIO_NO_DEBE_APARECER');
  });

  test('gestiona errores 429 (Retry-After), 503 y timeout preservando el mensaje del usuario', async ({ page, networkGuard }) => {
    networkGuard.allowHttpError(/\/v1\/chat\/completions/, 429);
    networkGuard.allowHttpError(/\/v1\/chat\/completions/, 503);
    networkGuard.allowConsoleError(/Error en inferencia|429|503|Failed to fetch|Failed to load resource/i);

    await openAuthenticatedChat(page);

    // 429 con Retry-After
    await inject429(page, '**/v1/chat/completions', 3, { once: true });
    await page.getByTestId('chat-input').fill('Consulta con límite 429');
    await page.getByTestId('chat-send-btn').click();
    await expect(page.getByTestId('chat-message-user').last()).toContainText('Consulta con límite 429');
    await expect(page.locator('[role="alert"][data-error-kind="RATE_LIMIT"]')).toBeVisible();

    // 503
    await inject503(page, '**/v1/chat/completions', 'Servicio en mantenimiento (503).', { once: true });
    await page.getByTestId('chat-input').fill('Consulta con fallo 503');
    await page.getByTestId('chat-send-btn').click();
    await expect(page.getByTestId('chat-message-user').last()).toContainText('Consulta con fallo 503');
    await expect(page.locator('[role="alert"][data-error-kind="503"]')).toBeVisible();

    // Timeout / aborto de red
    await delayAndAbort(page, '**/v1/chat/completions', 150, 'timedout', { once: true });
    await page.getByTestId('chat-input').fill('Consulta con timeout');
    await page.getByTestId('chat-send-btn').click();
    await expect(page.getByTestId('chat-message-user').last()).toContainText('Consulta con timeout');
    await expect(page.locator('[role="alert"][data-error-kind]').last()).toBeVisible();
  });
});

test.describe('Smoke de streaming contra backend real @live', () => {
  test('responde una consulta real desde el stack configurado', async ({ page }) => {
    const email = process.env.E2E_LIVE_EMAIL;
    const password = process.env.E2E_LIVE_PASSWORD;
    test.skip(
      !email || !password,
      'Requiere E2E_LIVE_EMAIL y E2E_LIVE_PASSWORD para iniciar sesión real (registro público deshabilitado).',
    );

    await page.goto('/login');
    await page.locator('input[type="email"], input[name="email"]').first().fill(email!);
    await page.locator('input[type="password"], input[name="password"]').first().fill(password!);
    await page.locator('button[type="submit"]').first().click();

    await page.waitForURL(/\/(home|user\/chat|admin\/users)$/, { timeout: 15_000 });
    await page.goto('/user/chat');

    const input = page.getByTestId('chat-input');
    await expect(input).toBeVisible({ timeout: 15_000 });
    await input.fill('Write a 1-line Python hello world');
    await page.getByTestId('chat-send-btn').click();

    await expect(page.getByTestId('chat-message-user').last()).toContainText('Write a 1-line Python hello world');

    const assistantMsg = page.getByTestId('chat-message-assistant').last();
    await expect(assistantMsg).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('chat-stop-btn')).toBeHidden({ timeout: 90_000 });
    await expect(page.locator('[role="alert"]')).toHaveCount(0);

    const text = (await assistantMsg.innerText()).trim();
    expect(text.length, 'La respuesta del asistente no debe estar vacía').toBeGreaterThan(0);
  });
});
