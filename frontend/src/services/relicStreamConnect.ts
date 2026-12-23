import { API_BASE_URL } from '../config/env';
import { getStoredToken, getStoredUser } from './controlPlaneAuth';

export interface StreamConnectParams {
  messages: unknown[];
  sessionId?: string;
  cartridge?: string;
  securityLevel: number;
  maxTokens: number;
  temperature: number;
  model?: string;
  credentialId?: string | null;
  signal?: AbortSignal;
}

function readStoredSelectedModel(): { model?: string; credentialId?: string | null } {
  try {
    const raw = localStorage.getItem('relic_selected_chat_model');
    if (!raw) return {};
    if (raw.startsWith('{')) return JSON.parse(raw) as { model?: string; credentialId?: string | null };
    return { model: raw };
  } catch {
    return {};
  }
}

export async function openRelicStream(params: StreamConnectParams): Promise<{ reader: ReadableStreamDefaultReader<Uint8Array>; cleanup: () => void; signal?: AbortSignal }> {
  const { messages, sessionId, cartridge, securityLevel, maxTokens, temperature, signal } = params;
  const stored = readStoredSelectedModel();
  const effectiveModel = params.model || stored.model;
  const effectiveCredentialId = params.credentialId ?? stored.credentialId ?? undefined;
  const url = `${API_BASE_URL}/v1/chat/completions`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getStoredToken();
  const user = getStoredUser();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (user?.id) headers['x-user-id'] = user.id;

  const connectController = new AbortController();
  let timedOut = false;
  const connectTimer = setTimeout(() => {
    timedOut = true;
    connectController.abort(new DOMException('Tiempo de espera agotado al conectar con el servidor (30s).', 'TimeoutError'));
  }, 30000);
  const onCallerAbort = () => connectController.abort(signal?.reason);

  if (signal) {
    if (signal.aborted) {
      clearTimeout(connectTimer);
      throw signal.reason instanceof Error ? signal.reason : new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        messages,
        session_id: sessionId,
        cartridge,
        security_level: securityLevel,
        stream: true,
        temperature,
        max_tokens: maxTokens,
        ...(effectiveModel ? { model: effectiveModel } : {}),
        ...(effectiveCredentialId ? { credentialId: effectiveCredentialId } : {}),
      }),
      signal: connectController.signal,
    });
  } catch (err: unknown) {
    signal?.removeEventListener('abort', onCallerAbort);
    if (timedOut || (err instanceof Error && err.name === 'TimeoutError')) {
      const timeoutErr = new Error('Tiempo de espera agotado al conectar con el servidor (30s).');
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(connectTimer);
  }

  if (!response.ok) {
    signal?.removeEventListener('abort', onCallerAbort);
    let errorDetail = '';
    try {
      const errJson = await response.json();
      if (errJson?.error) errorDetail = typeof errJson.error === 'string' ? errJson.error : String(errJson.error?.message || '');
    } catch {
      /* noop */
    }
    if (!errorDetail) {
      if (response.status === 429) {
        errorDetail = 'Demasiadas peticiones (429). Espera unos segundos e intenta nuevamente.';
      } else if (response.status === 502 || response.status === 503 || response.status === 504) {
        errorDetail = 'El servicio está sobrecargado o en mantenimiento temporal. Intenta nuevamente en unos segundos.';
      } else {
        errorDetail = `${response.status} - ${response.statusText}`;
      }
    }
    const httpErr = new Error(errorDetail) as Error & { status?: number };
    httpErr.status = response.status;
    throw httpErr;
  }

  if (!response.body) {
    signal?.removeEventListener('abort', onCallerAbort);
    throw new Error('El canal de streaming no devolvió datos.');
  }

  return {
    reader: response.body.getReader(),
    cleanup: () => { signal?.removeEventListener('abort', onCallerAbort); },
    signal,
  };
}
