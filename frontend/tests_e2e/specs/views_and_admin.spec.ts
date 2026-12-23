import { test, expect } from '../fixtures/network.fixture.ts';
import {
  TEST_USERS,
  mockAppShellEndpoints,
  mockAuthEndpoints,
  seedSession,
} from '../fixtures/auth.fixture.ts';
import {
  MOCK_ADMIN_USERS,
  MOCK_CONNECTORS,
  MOCK_CREATED_NODE,
  MOCK_FS_BROWSE,
  MOCK_SERVERS_OVERVIEW,
  MOCK_SKILLS,
} from '../fixtures/test-data.ts';

test.describe('Vistas principales y administración @mock', () => {
  test('explora carpetas en RelicFileExplorerModal, rechaza .. y restaura el foco al cerrar con Escape', async ({ page }) => {
    await seedSession(page, TEST_USERS.user);
    await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
    await mockAppShellEndpoints(page);

    await page.route('**/v1/fs/browse**', async (route) => {
      const url = new URL(route.request().url());
      const target = url.searchParams.get('path') || '';
      const payload = target.includes('proyectos') ? MOCK_FS_BROWSE.nested : MOCK_FS_BROWSE.root;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payload),
      });
    });

    await page.goto('/user/config');
    const trigger = page.getByRole('button', { name: /Explorar archivos/i });
    await expect(trigger).toBeVisible();
    await trigger.focus();
    await trigger.click();

    const modal = page.getByTestId('file-explorer-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('proyectos');

    // Navegación dentro de subcarpeta
    await modal.getByRole('button', { name: /Abrir carpeta proyectos/i }).click();
    await expect(modal).toContainText('demo.py');

    // Validación contra nombres con traversal (..)
    await modal.getByRole('button', { name: /Nueva carpeta/i }).click();
    await modal.getByLabel(/Nombre de la nueva carpeta/i).fill('../escapar');
    await modal.getByRole('button', { name: /^Crear$/i }).click();
    await expect(modal.getByRole('alert')).toContainText(/caracteres no permitidos/i);

    // Cierre con Escape y restauración de foco
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('muestra el catálogo de modelos disponibles para el usuario', async ({ page }) => {
    await seedSession(page, TEST_USERS.user);
    await mockAuthEndpoints(page, { meUser: TEST_USERS.user });
    await mockAppShellEndpoints(page);

    await page.goto('/user/models');
    await expect(page.getByRole('heading', { name: /Modelos Disponibles/i })).toBeVisible();
    await expect(page.locator('body')).toContainText(/Relic Local 7B|relic-local-7b/i);
    await expect(page.locator('body')).toContainText(/Gemini 2.5 Pro/i);
  });

  test('carga /admin/servers, muestra snapshot y exhibe nodeToken al registrar un nodo', async ({ page }) => {
    await seedSession(page, TEST_USERS.admin);
    await mockAuthEndpoints(page, { meUser: TEST_USERS.admin });
    await mockAppShellEndpoints(page);

    const nodes = [...MOCK_SERVERS_OVERVIEW.nodes];
    await page.route('**/api/admin/servers', async (route) => {
      if (route.request().method() === 'POST') {
        nodes.push({
          ...MOCK_CREATED_NODE.node,
          cpuPercent: 0,
          memoryUsedMb: 0,
          memoryTotalMb: 0,
          latencyMs: 0,
        });
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(MOCK_CREATED_NODE),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...MOCK_SERVERS_OVERVIEW, nodes }),
      });
    });

    // Evitar error de red del WebSocket en entorno @mock
    await page.routeWebSocket(/\/ws\/servers/, (ws) => {
      ws.send(JSON.stringify(MOCK_SERVERS_OVERVIEW));
    });

    await page.goto('/admin/servers');
    const serversTable = page.getByTestId('admin-servers-table');
    await expect(serversTable).toBeVisible();
    await expect(serversTable).toContainText('gpu-worker-01');

    await page.getByRole('button', { name: /Conectar servidor/i }).click();
    await page.getByPlaceholder('ej: gpu-worker-02').fill('gpu-worker-02');
    await page.getByPlaceholder('10.0.1.24').fill('10.0.1.24');
    await page.getByRole('button', { name: /Registrar nodo/i }).click();

    await expect(page.locator('body')).toContainText(MOCK_CREATED_NODE.nodeToken);
    await page.getByRole('button', { name: /^Listo$/i }).click();
    await expect(serversTable).toContainText('gpu-worker-02');
  });

  test('renderiza vistas /admin/connectors, /admin/skills y /admin/users', async ({ page }) => {
    await seedSession(page, TEST_USERS.admin);
    await mockAuthEndpoints(page, { meUser: TEST_USERS.admin });
    await mockAppShellEndpoints(page);

    await page.route('**/v1/connectors**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_CONNECTORS),
      });
    });
    await page.route('**/api/skills**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_SKILLS),
      });
    });
    await page.route('**/api/admin/users**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_ADMIN_USERS),
      });
    });

    await page.goto('/admin/connectors');
    await expect(page.getByRole('heading', { name: /^Conectores$/i })).toBeVisible();
    await expect(page.locator('body')).toContainText('Carpetas locales seguras');
    await expect(page.locator('body')).toContainText('Puente MCP local');

    await page.goto('/admin/skills');
    await expect(page.getByRole('heading', { name: /^Skills$/i })).toBeVisible();
    await expect(page.locator('body')).toContainText('Resumen Ejecutivo');
    await expect(page.locator('body')).toContainText('Revisión de Código');

    await page.goto('/admin/users');
    const usersTable = page.getByTestId('admin-users-table');
    await expect(usersTable).toBeVisible();
    await expect(usersTable).toContainText('admin@simpledomain.test');
    await expect(usersTable).toContainText('usuario@simpledomain.test');
  });
});
