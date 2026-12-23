import { test, expect } from '../fixtures/network.fixture.ts';
import {
  TEST_USERS,
  TOKEN_KEY,
  USER_KEY,
  createTestJwt,
  mockAppShellEndpoints,
  mockAuthEndpoints,
  seedSession,
} from '../fixtures/auth.fixture.ts';

test.describe('Autenticación y enrutamiento @mock', () => {
  test('carga /home en frío sin flash hacia /admin', async ({ page }) => {
    const visitedPaths: string[] = [];
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) {
        visitedPaths.push(new URL(frame.url()).pathname);
      }
    });

    await mockAuthEndpoints(page);
    await page.goto('/home');

    await expect(page.getByRole('heading', { name: /Tu IA soberana/i })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/home');
    expect(visitedPaths.some((p) => p.startsWith('/admin'))).toBe(false);
  });

  test('muestra error 401 en login inválido con auth-error', async ({ page, networkGuard }) => {
    networkGuard.allowHttpError(/\/api\/auth\/login/, 401);
    await mockAuthEndpoints(page);

    await page.goto('/login');
    await page.getByTestId('auth-email').fill('invalido@simpledomain.test');
    await page.getByTestId('auth-password').fill('clave-incorrecta');
    await page.getByTestId('auth-submit').click();

    const errorBox = page.getByTestId('auth-error');
    await expect(errorBox).toBeVisible();
    await expect(errorBox).toContainText(/Credenciales inválidas/i);
    await expect(page).toHaveURL(/\/login$/);
  });

  test('permite login válido como usuario estándar y redirige a /user/chat', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
    await mockAppShellEndpoints(page);

    await page.goto('/login');
    await page.getByTestId('auth-email').fill(TEST_USERS.user.email);
    await page.getByTestId('auth-password').fill('UserPass123!');
    await page.getByTestId('auth-submit').click();

    await expect(page).toHaveURL(/\/user\/chat$/);
    await expect(page.getByTestId('chat-input')).toBeVisible();
  });

  test('permite login válido como administrador y redirige a /admin/users', async ({ page }) => {
    await mockAuthEndpoints(page, { meUser: TEST_USERS.admin });
    await mockAppShellEndpoints(page);
    await page.route('**/api/admin/users**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([TEST_USERS.admin, TEST_USERS.user]),
      });
    });

    await page.goto('/login');
    await page.getByTestId('auth-email').fill(TEST_USERS.admin.email);
    await page.getByTestId('auth-password').fill('AdminPass123!');
    await page.getByTestId('auth-submit').click();

    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(page.getByTestId('admin-users-table')).toBeVisible();
  });

  test('muestra ForcePasswordChangeModal y permite completar el cambio obligatorio', async ({ page }) => {
    await seedSession(page, TEST_USERS.forcePwd);
    await mockAuthEndpoints(page, {
      meUser: TEST_USERS.forcePwd,
      changePasswordUser: { ...TEST_USERS.forcePwd, mustChangePassword: false },
    });
    await mockAppShellEndpoints(page);

    await page.goto('/user/chat');

    const dialog = page.getByRole('dialog', { name: /Cambio de contraseña requerido/i });
    await expect(dialog).toBeVisible();

    const inputs = dialog.locator('input[type="password"]');
    await inputs.nth(0).fill('Temporal123!');
    await inputs.nth(1).fill('NuevaSegura123!');
    await inputs.nth(2).fill('NuevaSegura123!');
    await dialog.getByRole('button', { name: /Actualizar contraseña/i }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('chat-input')).toBeVisible();
  });

  test('mantiene sesión local y muestra banner offline si /api/auth/me responde 503', async ({ page, networkGuard }) => {
    networkGuard.allowHttpError(/\/api\/auth\/me/, 503);
    networkGuard.allowConsoleError(/503|Service Unavailable|Failed to load resource/i);

    await seedSession(page, TEST_USERS.user, createTestJwt(TEST_USERS.user));
    await mockAuthEndpoints(page, { meStatus: 503 });
    await mockAppShellEndpoints(page);

    await page.goto('/user/chat');
    await page.reload();

    await expect(page.getByText(/Servidor no disponible — tu sesión se mantiene activa localmente/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Reintentar/i })).toBeVisible();
    await expect(page.getByTestId('chat-input')).toBeVisible();

    const storedToken = await page.evaluate((key) => window.localStorage.getItem(key), TOKEN_KEY);
    const storedUser = await page.evaluate((key) => window.localStorage.getItem(key), USER_KEY);
    expect(storedToken).toBeTruthy();
    expect(storedUser).toContain(TEST_USERS.user.email);
  });

  test('redirige rutas legacy (/plans, /versions, /admin/versions) hacia /home', async ({ page }) => {
    await mockAuthEndpoints(page);

    for (const legacyPath of ['/plans', '/versions', '/admin/versions']) {
      await page.goto(legacyPath);
      await expect(page).toHaveURL(/\/home$/);
      await expect(page.getByRole('heading', { name: /Tu IA soberana/i })).toBeVisible();
    }
  });

  test('bloquea el acceso a /admin/* para un usuario estándar', async ({ page }) => {
    await seedSession(page, TEST_USERS.user);
    await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
    await mockAppShellEndpoints(page);

    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/user\/chat$/);
    await expect(page.getByTestId('admin-users-table')).toHaveCount(0);
    await expect(page.getByTestId('chat-input')).toBeVisible();
  });
});
