import { test, expect } from '../fixtures/network.fixture.ts';
import {
  TEST_USERS,
  TOKEN_KEY,
  USER_KEY,
  mockAppShellEndpoints,
  mockAuthEndpoints,
  seedSession,
} from '../fixtures/auth.fixture.ts';
import { MOCK_FS_BROWSE } from '../fixtures/test-data.ts';

test.describe('Resiliencia, sincronización multi-pestaña y accesibilidad @mock', () => {
  test('sincroniza logout entre dos pestañas vía storage y BroadcastChannel', async ({ context }) => {
    const pageA = await context.newPage();
    const pageB = await context.newPage();

    await seedSession(context, TEST_USERS.user);
    for (const p of [pageA, pageB]) {
      await mockAuthEndpoints(p, { meUser: TEST_USERS.user });
      await mockAppShellEndpoints(p);
    }

    await pageA.goto('/user/chat');
    await pageB.goto('/user/chat');
    await expect(pageA.getByTestId('chat-input')).toBeVisible();
    await expect(pageB.getByTestId('chat-input')).toBeVisible();

    // Limpiar sesión en pestaña A y emitir evento en relic_auth
    await pageA.evaluate(
      ({ tokenKey, userKey }) => {
        window.localStorage.removeItem(tokenKey);
        window.localStorage.removeItem(userKey);
        const ch = new BroadcastChannel('relic_auth');
        ch.postMessage({ type: 'logout' });
        ch.close();
      },
      { tokenKey: TOKEN_KEY, userKey: USER_KEY },
    );

    await expect(pageB).toHaveURL(/\/home$/);
    await expect(pageB.getByRole('heading', { name: /Tu IA soberana/i })).toBeVisible();

    await pageA.close();
    await pageB.close();
  });

  test('tolera QuotaExceededError en localStorage sin romper el render', async ({ page }) => {
    await seedSession(page, TEST_USERS.user);
    await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
    await mockAppShellEndpoints(page);

    await page.addInitScript(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function patchedSetItem(key: string, value: string) {
        if (key.startsWith('relic_session_') || key.startsWith('relic_chat_sessions_backup_')) {
          throw new DOMException('Cuota de almacenamiento excedida', 'QuotaExceededError');
        }
        return originalSetItem.call(this, key, value);
      };
    });

    await page.goto('/user/chat');
    await expect(page.getByTestId('chat-input')).toBeVisible();
  });

  test('mantiene focus trap con Tab/Shift+Tab y cierra con Esc en modales', async ({ page }) => {
    await seedSession(page, TEST_USERS.user);
    await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
    await mockAppShellEndpoints(page);
    await page.route('**/v1/fs/browse**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_FS_BROWSE.root),
      });
    });

    await page.goto('/user/config');
    const trigger = page.getByRole('button', { name: /Explorar archivos/i });
    await trigger.click();

    const modal = page.getByTestId('file-explorer-modal');
    await expect(modal).toBeVisible();

    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const inside = await modal.evaluate((el) => el.contains(document.activeElement));
      expect(inside).toBe(true);
    }

    await page.keyboard.press('Shift+Tab');
    const insideReverse = await modal.evaluate((el) => el.contains(document.activeElement));
    expect(insideReverse).toBe(true);

    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('no presenta desborde horizontal en vistas clave (responsive)', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
    await mockAppShellEndpoints(page);

    await page.goto('/home');
    const homeOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(homeOverflow.scrollWidth).toBeLessThanOrEqual(homeOverflow.clientWidth);

    await seedSession(page, TEST_USERS.user);
    for (const route of ['/user/chat', '/user/config']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth, `overflow horizontal en ${route}`).toBeLessThanOrEqual(overflow.clientWidth);
    }
  });
});
