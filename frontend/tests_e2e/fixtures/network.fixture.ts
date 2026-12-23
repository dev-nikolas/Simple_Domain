import { test as base, expect } from '@playwright/test';
import type { Page, Route } from '@playwright/test';

export interface HttpErrorAllowance {
  urlPattern: RegExp;
  status: number;
}

export interface NetworkGuard {
  allowConsoleError: (pattern: RegExp) => void;
  allowPageError: (pattern: RegExp) => void;
  allowHttpError: (urlPattern: RegExp, status: number) => void;
  pageErrors: string[];
  consoleErrors: string[];
  httpErrors: Array<{ url: string; status: number }>;
}

/**
 * Fixture global que falla el test ante `pageerror`, `console.error` o
 * respuestas HTTP >= 400 que no estén explícitamente permitidas.
 */
export const test = base.extend<{ networkGuard: NetworkGuard }>({
  networkGuard: [
    async ({ page }, use) => {
      const allowedConsole: RegExp[] = [];
      const allowedPage: RegExp[] = [];
      const allowedHttp: HttpErrorAllowance[] = [];

      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];
      const httpErrors: Array<{ url: string; status: number }> = [];

      const onPageError = (err: Error) => {
        const msg = err.message || String(err);
        if (!allowedPage.some((re) => re.test(msg))) {
          pageErrors.push(msg);
        }
      };

      const onConsole = (msg: { type: () => string; text: () => string }) => {
        if (msg.type() !== 'error') return;
        const text = msg.text();
        if (allowedConsole.some((re) => re.test(text))) return;
        const statusMatch = text.match(/Failed to load resource:.*status of (\d{3})\b/i);
        if (statusMatch) {
          const code = Number(statusMatch[1]);
          if (allowedHttp.some((entry) => entry.status === code)) return;
        }
        consoleErrors.push(text);
      };

      const onResponse = (res: { url: () => string; status: () => number }) => {
        const status = res.status();
        if (status < 400) return;
        const url = res.url();
        const permitted = allowedHttp.some(
          (entry) => entry.status === status && entry.urlPattern.test(url),
        );
        if (!permitted) {
          httpErrors.push({ url, status });
        }
      };

      page.on('pageerror', onPageError);
      page.on('console', onConsole);
      page.on('response', onResponse);

      await use({
        allowConsoleError: (pattern) => {
          allowedConsole.push(pattern);
        },
        allowPageError: (pattern) => {
          allowedPage.push(pattern);
        },
        allowHttpError: (urlPattern, status) => {
          allowedHttp.push({ urlPattern, status });
        },
        pageErrors,
        consoleErrors,
        httpErrors,
      });

      page.off('pageerror', onPageError);
      page.off('console', onConsole);
      page.off('response', onResponse);

      const failures: string[] = [];
      if (pageErrors.length > 0) {
        failures.push(`pageerror no esperado:\n- ${pageErrors.join('\n- ')}`);
      }
      if (consoleErrors.length > 0) {
        failures.push(`console.error no esperado:\n- ${consoleErrors.join('\n- ')}`);
      }
      if (httpErrors.length > 0) {
        failures.push(
          `HTTP >= 400 no esperado:\n- ${httpErrors.map((e) => `${e.status} ${e.url}`).join('\n- ')}`,
        );
      }
      expect(failures, failures.join('\n\n')).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export function formatSseEvent(event: string, data: unknown): string {
  const payload = typeof data === 'string' ? data : JSON.stringify(data);
  return `event: ${event}\ndata: ${payload}\n\n`;
}

/**
 * Emite una secuencia determinista de chunks SSE `event: text` seguida de `event: done`.
 */
export function buildTextSseBody(chunks: string[], options?: { sessionTitle?: { sessionId: string; title: string } }): string {
  const parts: string[] = [
    formatSseEvent('state', { state: 'generating' }),
  ];
  if (options?.sessionTitle) {
    parts.push(formatSseEvent('session_title', options.sessionTitle));
  }
  for (const delta of chunks) {
    parts.push(formatSseEvent('text', { delta }));
  }
  parts.push(formatSseEvent('state', { state: 'done' }));
  parts.push(formatSseEvent('done', '[DONE]'));
  return parts.join('');
}

export interface ToolCallSseItem {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output: string;
  status: 'done' | 'error' | 'approval_required';
  ms?: number;
  truncated?: boolean;
  approvalId?: string;
}

/**
 * Emite eventos SSE `tool_start` / `tool_end` seguidos de texto opcional y cierre.
 */
export function buildToolCallSseBody(tool: ToolCallSseItem, trailingText = ''): string {
  const parts: string[] = [
    formatSseEvent('state', { state: 'executing_tool', tool: tool.name }),
    formatSseEvent('tool_start', { id: tool.id, name: tool.name, input: tool.input }),
    formatSseEvent('tool_end', {
      id: tool.id,
      name: tool.name,
      status: tool.status,
      output: tool.output,
      ms: tool.ms ?? 25,
      truncated: Boolean(tool.truncated),
      approvalId: tool.approvalId,
    }),
  ];
  if (trailingText) {
    parts.push(formatSseEvent('state', { state: 'generating' }));
    parts.push(formatSseEvent('text', { delta: trailingText }));
  }
  parts.push(formatSseEvent('state', { state: 'done' }));
  parts.push(formatSseEvent('done', '[DONE]'));
  return parts.join('');
}

export async function streamChunks(
  page: Page,
  urlPattern: RegExp | string,
  chunks: string[],
  options?: { status?: number; once?: boolean; sessionTitle?: { sessionId: string; title: string } },
): Promise<void> {
  const body = buildTextSseBody(chunks, { sessionTitle: options?.sessionTitle });
  await page.route(
    urlPattern,
    async (route: Route) => {
      await route.fulfill({
        status: options?.status ?? 200,
        contentType: 'text/event-stream; charset=utf-8',
        headers: {
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
        body,
      });
    },
    options?.once ? { times: 1 } : undefined,
  );
}

export async function emitToolCall(
  page: Page,
  urlPattern: RegExp | string,
  tool: ToolCallSseItem,
  trailingText = '',
  options?: { once?: boolean },
): Promise<void> {
  const body = buildToolCallSseBody(tool, trailingText);
  await page.route(
    urlPattern,
    async (route: Route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream; charset=utf-8',
        headers: { 'Cache-Control': 'no-cache' },
        body,
      });
    },
    options?.once ? { times: 1 } : undefined,
  );
}

export async function inject429(
  page: Page,
  urlPattern: RegExp | string,
  retryAfterSeconds = 2,
  options?: { once?: boolean },
): Promise<void> {
  await page.route(
    urlPattern,
    async (route: Route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        headers: { 'Retry-After': String(retryAfterSeconds) },
        body: JSON.stringify({
          error: `Demasiadas peticiones (429). Reintenta en ${retryAfterSeconds}s.`,
        }),
      });
    },
    options?.once ? { times: 1 } : undefined,
  );
}

export async function inject503(
  page: Page,
  urlPattern: RegExp | string,
  message = 'Servicio temporalmente no disponible (503).',
  options?: { once?: boolean },
): Promise<void> {
  await page.route(
    urlPattern,
    async (route: Route) => {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: message }),
      });
    },
    options?.once ? { times: 1 } : undefined,
  );
}

export async function delayAndAbort(
  page: Page,
  urlPattern: RegExp | string,
  delayMs = 500,
  errorCode: 'timedout' | 'aborted' | 'connectionrefused' = 'timedout',
  options?: { once?: boolean },
): Promise<void> {
  await page.route(
    urlPattern,
    async (route: Route) => {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      await route.abort(errorCode);
    },
    options?.once ? { times: 1 } : undefined,
  );
}
