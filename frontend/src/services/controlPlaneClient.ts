import { getControlPlaneUrl, getStoredToken } from './controlPlaneAuth';

export async function cpFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getControlPlaneUrl().replace(/\/+$/, '');
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...options,
      cache: 'no-store',
      signal: options.signal ?? AbortSignal.timeout(15000),
      headers,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'TimeoutError') {
      const timeoutErr = new Error('Tiempo de espera agotado al conectar con el servidor (15s).');
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  }

  if (!res.ok) {
    let message =
      res.status === 429
        ? 'Demasiadas peticiones (429). Espera unos segundos e intenta nuevamente.'
        : `Error ${res.status}`;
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
