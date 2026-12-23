import type { Page } from '@playwright/test';
import {
  test,
  expect,
  emitToolCall,
  streamChunks,
} from '../fixtures/network.fixture.ts';
import {
  TEST_USERS,
  mockAppShellEndpoints,
  mockAuthEndpoints,
  seedSession,
} from '../fixtures/auth.fixture.ts';
import {
  TOOL_SIMULATION,
  XSS_MARKDOWN_RESPONSE,
} from '../fixtures/test-data.ts';

async function prepareChat(page: Page) {
  await seedSession(page, TEST_USERS.user);
  await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
  await mockAppShellEndpoints(page);
  await page.goto('/user/chat');
  await expect(page.getByTestId('chat-input')).toBeVisible();
}

test.describe('Herramientas del agente y seguridad @mock', () => {
  test('renderiza eventos tool_start/tool_end con tool-status-badge y aviso discreto', async ({ page }) => {
    await prepareChat(page);

    await emitToolCall(
      page,
      '**/v1/chat/completions',
      TOOL_SIMULATION.readDocs,
      'Resumen completado a partir de la documentación consultada.',
      { once: true },
    );

    await page.getByTestId('chat-input').fill('Busca información de arquitectura en docs');
    await page.getByTestId('chat-send-btn').click();

    const badge = page.getByTestId('tool-status-badge').first();
    await expect(badge).toBeVisible();
    await expect(badge).toContainText('Completado');
    await expect(page.getByTestId('chat-message-assistant').last()).toContainText('Resumen completado');
  });

  test('neutraliza payloads XSS en respuestas Markdown sin ejecutar scripts', async ({ page }) => {
    await prepareChat(page);
    await streamChunks(page, '**/v1/chat/completions', [XSS_MARKDOWN_RESPONSE], { once: true });

    await page.getByTestId('chat-input').fill('Ejecuta prueba de sanitización');
    await page.getByTestId('chat-send-btn').click();

    const assistantMsg = page.getByTestId('chat-message-assistant').last();
    await expect(assistantMsg).toContainText('Texto posterior seguro.');

    const xssFlag = await page.evaluate(() => (window as unknown as { __xss?: unknown }).__xss);
    expect(xssFlag).toBeUndefined();
    await expect(assistantMsg.locator('script')).toHaveCount(0);
    await expect(assistantMsg.locator('img[onerror]')).toHaveCount(0);
  });

  test('muestra rechazo limpio ante traversal (../../etc/passwd) y SSRF (169.254.169.254)', async ({ page }) => {
    await prepareChat(page);

    await emitToolCall(
      page,
      '**/v1/chat/completions',
      TOOL_SIMULATION.pathTraversal,
      'No fue posible leer la ruta solicitada.',
      { once: true },
    );
    await page.getByTestId('chat-input').fill('Lee ../../etc/passwd');
    await page.getByTestId('chat-send-btn').click();

    const firstBadge = page.getByTestId('tool-status-badge').last();
    await expect(firstBadge).toBeVisible();
    await expect(firstBadge).toContainText('Error');

    const bodyAfterTraversal = await page.locator('body').innerText();
    expect(bodyAfterTraversal).not.toMatch(/root:x:0:0:/);
    expect(bodyAfterTraversal).not.toMatch(/C:\\Users\\/i);

    await emitToolCall(
      page,
      '**/v1/chat/completions',
      TOOL_SIMULATION.ssrfBlocked,
      'La solicitud fue bloqueada por política de red.',
      { once: true },
    );
    await page.getByTestId('chat-input').fill('Consulta http://169.254.169.254/latest/meta-data/');
    await page.getByTestId('chat-send-btn').click();

    const secondBadge = page.getByTestId('tool-status-badge').last();
    await expect(secondBadge).toBeVisible();
    await expect(secondBadge).toContainText('Error');

    const bodyAfterSsrf = await page.locator('body').innerText();
    expect(bodyAfterSsrf).not.toMatch(/AKIA[0-9A-Z]{16}/);
    expect(bodyAfterSsrf).not.toMatch(/ami-id|instance-id/i);
  });
});
