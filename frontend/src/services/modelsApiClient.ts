import { getStoredToken } from './controlPlaneAuth';

export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  const headers: Record<string, string> = { ...extra };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchWithTimeout(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, {
      ...init,
      signal: init?.signal ?? AbortSignal.timeout(15000),
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'TimeoutError') {
      const timeoutErr = new Error('Tiempo de espera agotado al conectar con el servicio de modelos (15s).');
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  }
}

export async function parseApiJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMsg = data?.error?.message || data?.error;
    const errMsg =
      rawMsg ||
      (res.status === 429
        ? 'Demasiadas peticiones (429). Espera unos segundos e intenta nuevamente.'
        : `HTTP ${res.status}`);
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
