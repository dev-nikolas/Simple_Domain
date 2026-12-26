import { getStoredToken } from './controlPlaneAuth';

const MAX_GET_RETRIES = 2;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapStatusMessage(status: number): string {
  if (status === 429) {
    return 'Demasiadas peticiones (429). Espera unos segundos e intenta nuevamente.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'El servicio de modelos está sobrecargado o en mantenimiento temporal. Intenta nuevamente en unos segundos.';
  }
  return `HTTP ${status}`;
}

export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  const headers: Record<string, string> = { ...extra };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchWithTimeout(
  input: string,
  init?: RequestInit,
  timeoutMs = 15000
): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const isIdempotentGet = method === 'GET';
  const maxAttempts = isIdempotentGet ? MAX_GET_RETRIES + 1 : 1;
  const timeoutSec = Math.round(timeoutMs / 1000);

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(input, {
        ...init,
        signal: init?.signal ?? AbortSignal.timeout(timeoutMs),
      });
      if (isIdempotentGet && RETRYABLE_STATUSES.has(res.status) && attempt < maxAttempts - 1 && !init?.signal?.aborted) {
        await waitMs(400 * Math.pow(2, attempt));
        continue;
      }
      return res;
    } catch (err: unknown) {
      lastErr = err;
      if (err instanceof Error && err.name === 'TimeoutError') {
        const timeoutErr = new Error(
          `Tiempo de espera agotado al conectar con el servicio de modelos (${timeoutSec}s).`
        );
        timeoutErr.name = 'TimeoutError';
        if (isIdempotentGet && attempt < maxAttempts - 1 && !init?.signal?.aborted) {
          await waitMs(400 * Math.pow(2, attempt));
          continue;
        }
        throw timeoutErr;
      }
      if (isIdempotentGet && attempt < maxAttempts - 1 && !init?.signal?.aborted && (err instanceof TypeError)) {
        await waitMs(400 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('No se pudo conectar con el servicio de modelos.');
}

export async function parseApiJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMsg = data?.error?.message || data?.error;
    const errMsg = rawMsg || mapStatusMessage(res.status);
    const err = new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg)) as Error & {
      code?: string;
      status?: number;
    };
    err.code = data?.error?.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}
