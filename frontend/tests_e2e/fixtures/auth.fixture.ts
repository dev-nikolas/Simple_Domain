import type { BrowserContext, Page, Route } from '@playwright/test';
import {
  MOCK_AVAILABLE_MODELS,
  MOCK_MODELS_OVERVIEW,
} from './test-data.ts';

export const TOKEN_KEY = 'sd_cp_token';
export const USER_KEY = 'sd_cp_user';

export interface TestUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user' | 'operator' | 'analyst';
  activeAccount: boolean;
  mustChangePassword?: boolean;
  cloudAccess?: boolean;
  tokenLimit?: number | null;
}

export const TEST_USERS: Record<'user' | 'admin' | 'forcePwd', TestUser> = {
  user: {
    id: 'usr-std-01',
    email: 'usuario@simpledomain.test',
    name: 'Usuario Estándar',
    role: 'user',
    activeAccount: true,
    cloudAccess: true,
    tokenLimit: 100_000,
  },
  admin: {
    id: 'usr-admin-01',
    email: 'admin@simpledomain.test',
    name: 'Admin Principal',
    role: 'admin',
    activeAccount: true,
    cloudAccess: true,
    tokenLimit: null,
  },
  forcePwd: {
    id: 'usr-pwd-01',
    email: 'temporal@simpledomain.test',
    name: 'Usuario Temporal',
    role: 'user',
    activeAccount: true,
    mustChangePassword: true,
    cloudAccess: false,
    tokenLimit: 50_000,
  },
};

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Construye un JWT sintético con `exp` futuro válido para parseJwtPayload().
 * No es una credencial real; se usa únicamente para tests con mocks locales.
 */
export function createTestJwt(
  user: Pick<TestUser, 'id' | 'email' | 'role'>,
  expOffsetSec = 3600,
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + expOffsetSec,
    }),
  );
  return `${header}.${payload}.test_signature`;
}

export function buildStorageState(user: TestUser, origin: string) {
  const token = createTestJwt(user);
  return {
    cookies: [],
    origins: [
      {
        origin,
        localStorage: [
          { name: TOKEN_KEY, value: token },
          { name: USER_KEY, value: JSON.stringify(user) },
        ],
      },
    ],
  };
}

/**
 * Siembra `sd_cp_token` y `sd_cp_user` antes del primer script de la app.
 */
export async function seedSession(
  target: Page | BrowserContext,
  user: TestUser,
  token = createTestJwt(user),
): Promise<string> {
  await target.addInitScript(
    ({ tokenKey, userKey, t, u }) => {
      try {
        window.localStorage.setItem(tokenKey, t);
        window.localStorage.setItem(userKey, JSON.stringify(u));
      } catch {
        // Ignorar si el test simula QuotaExceededError antes de sembrar
      }
    },
    { tokenKey: TOKEN_KEY, userKey: USER_KEY, t: token, u: user },
  );
  return token;
}

export interface MockAuthOptions {
  meUser?: TestUser;
  meStatus?: number;
  loginHandler?: (body: { email?: string; password?: string }) => {
    status: number;
    body: unknown;
  };
  changePasswordUser?: TestUser;
}

/**
 * Mockea endpoints de autenticación del Control Plane para modo @mock.
 */
export async function mockAuthEndpoints(
  page: Page,
  options: MockAuthOptions = {},
): Promise<void> {
  await page.route('**/api/setup/status**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        requiresSetup: false,
        registrationMode: 'open',
      }),
    });
  });

  await page.route('**/api/auth/me', async (route: Route) => {
    const status = options.meStatus ?? 200;
    if (status >= 400) {
      await route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({
          error: status === 401 ? 'Sesión inválida o expirada.' : 'Servicio temporalmente no disponible.',
        }),
      });
      return;
    }
    const user = options.meUser ?? TEST_USERS.user;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user }),
    });
  });

  await page.route('**/api/auth/login', async (route: Route) => {
    const body = (route.request().postDataJSON() ?? {}) as { email?: string; password?: string };
    if (options.loginHandler) {
      const custom = options.loginHandler(body);
      await route.fulfill({
        status: custom.status,
        contentType: 'application/json',
        body: JSON.stringify(custom.body),
      });
      return;
    }

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (email === TEST_USERS.admin.email && password === 'AdminPass123!') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: createTestJwt(TEST_USERS.admin), user: TEST_USERS.admin }),
      });
      return;
    }
    if (email === TEST_USERS.user.email && password === 'UserPass123!') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: createTestJwt(TEST_USERS.user), user: TEST_USERS.user }),
      });
      return;
    }
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Credenciales inválidas.' }),
    });
  });

  await page.route('**/api/auth/change-password', async (route: Route) => {
    const updated: TestUser = options.changePasswordUser ?? {
      ...(options.meUser ?? TEST_USERS.forcePwd),
      mustChangePassword: false,
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        token: createTestJwt(updated),
        user: updated,
      }),
    });
  });

  await page.route('**/api/auth/ws-ticket', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ticket: 'ws_ticket_e2e_mock', expiresInSec: 60 }),
    });
  });
}

/**
 * Mockea endpoints de bootstrap y telemetría de fondo para mantener los tests @mock
 * deterministas y sin errores HTTP >= 400 accidentales.
 */
export async function mockAppShellEndpoints(page: Page): Promise<void> {
  await page.route('**/v1/bootstrap**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        sessions: [],
        modelsOverview: MOCK_MODELS_OVERVIEW,
        engineStatus: {
          online: true,
          warmedUp: true,
          activeModelId: 'relic-local-7b',
          activeDraftModelId: null,
          speculativeActive: false,
        },
      }),
    });
  });

  await page.route('**/v1/models', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_MODELS_OVERVIEW),
    });
  });

  await page.route('**/v1/cartridges**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ cartridges: [] }),
    });
  });

  await page.route('**/v1/tools/active**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ processes: [] }),
    });
  });

  await page.route('**/v1/sessions', async (route: Route) => {
    const method = route.request().method();
    if (method === 'POST') {
      const payload = (route.request().postDataJSON() ?? {}) as { id?: string; title?: string; messages?: unknown[] };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: payload.id || `sess_${Date.now()}`,
          title: payload.title || 'Conversación de prueba',
          messages: payload.messages || [],
          updatedAt: Date.now(),
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });

  await page.route('**/v1/sessions/**', async (route: Route) => {
    const method = route.request().method();
    const url = route.request().url();
    const match = url.match(/\/v1\/sessions\/([^/?]+)/);
    const id = match?.[1] || 'sess_mock';
    if (method === 'DELETE') {
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    const payload = (route.request().postDataJSON() ?? {}) as { title?: string; messages?: unknown[] };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id,
        title: payload.title || 'Conversación de prueba',
        messages: payload.messages || [],
        updatedAt: Date.now(),
      }),
    });
  });

  await page.route('**/api/models/available**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_AVAILABLE_MODELS),
    });
  });

  await page.route('**/api/models/published**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ enabledModels: MOCK_AVAILABLE_MODELS.enabledModels }),
    });
  });

  await page.route('**/api/user/subscription/me**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        used: 1200,
        limit: 100_000,
        remaining: 98_800,
        pctUsed: 1,
        resetAt: '2027-01-01T00:00:00.000Z',
        exempt: false,
      }),
    });
  });

  await page.route('**/api/user/config**', async (route: Route) => {
    const method = route.request().method();
    const base = {
      userId: TEST_USERS.user.id,
      enableRelicAgent: true,
      systemPrompt: '',
      maxTokens: 2048,
    };
    const body = method === 'PUT' ? { ...base, ...(route.request().postDataJSON() as Record<string, unknown>) } : base;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });

  await page.route('**/api/user/gateway-keys**', async (route: Route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ keys: [] }) });
  });

  await page.route('**/api/user/external-credentials**', async (route: Route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ credentials: [] }) });
  });

  await page.route('**/api/run-ledger**', async (route: Route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [] }) });
  });

  await page.route('**/v1/connection/profile**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mode: 'local',
        host: '127.0.0.1',
        gatewayUrl: 'http://127.0.0.1:3001',
        controlPlaneUrl: 'http://127.0.0.1:4100',
      }),
    });
  });

  await page.route('**/health**', async (route: Route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
  });
}
