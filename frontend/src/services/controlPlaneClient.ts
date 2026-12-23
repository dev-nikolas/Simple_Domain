import { getControlPlaneUrl, getStoredToken } from './controlPlaneAuth';

const MAX_GET_RETRIES = 2;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

function mapHttpErrorMessage(status: number): string {
  if (status === 429) {
    return 'Demasiadas peticiones (429). Espera unos segundos e intenta nuevamente.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'El servicio está sobrecargado o en mantenimiento temporal. Intenta nuevamente en unos segundos.';
  }
  return `Error ${status}`;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function cpFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getControlPlaneUrl().replace(/\/+$/, '');
  const token = getStoredToken();
  const method = (options.method || 'GET').toUpperCase();
  const isIdempotentGet = method === 'GET';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response | null = null;
  let lastErr: unknown = null;
  const maxAttempts = isIdempotentGet ? MAX_GET_RETRIES + 1 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      res = await fetch(`${baseUrl}${path}`, {
        ...options,
        cache: 'no-store',
        signal: options.signal ?? AbortSignal.timeout(15000),
        headers,
      });
      if (isIdempotentGet && RETRYABLE_STATUSES.has(res.status) && attempt < maxAttempts - 1 && !options.signal?.aborted) {
        await waitMs(400 * Math.pow(2, attempt));
        continue;
      }
      break;
    } catch (err: unknown) {
      lastErr = err;
      if (err instanceof Error && err.name === 'TimeoutError') {
        const timeoutErr = new Error('Tiempo de espera agotado al conectar con el servidor (15s).');
        timeoutErr.name = 'TimeoutError';
        if (isIdempotentGet && attempt < maxAttempts - 1 && !options.signal?.aborted) {
          await waitMs(400 * Math.pow(2, attempt));
          continue;
        }
        throw timeoutErr;
      }
      if (isIdempotentGet && attempt < maxAttempts - 1 && !options.signal?.aborted && (err instanceof TypeError)) {
        await waitMs(400 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }

  if (!res) {
    throw lastErr instanceof Error ? lastErr : new Error('No se pudo conectar con el servidor.');
  }

  if (!res.ok) {
    let message = mapHttpErrorMessage(res.status);
    try {
      const data = (await res.json()) as { error?: string; message?: string };
      message = data.error || data.message || message;
    } catch {
      // ignore json parse error
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  if (res.status === 204) {
    return {} as T;
  }

  return (await res.json()) as T;
}
