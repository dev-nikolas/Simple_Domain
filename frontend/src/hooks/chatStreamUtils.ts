import { ChatStreamState, ChatStreamStateInfo } from '../types/relic';

export type { ChatStreamState, ChatStreamStateInfo };
export const IDLE_STREAM_STATE: ChatStreamStateInfo = { state: 'idle' };

export function classifyChatError(error: any): { tag: string; message: string } {
  const rawMsg = String(error?.message || 'Error conectando con RELIC');
  const status = error?.status;
  const lower = rawMsg.toLowerCase();

  if (status === 403 || lower.includes('403') || lower.includes('cuenta inactiva') || lower.includes('inactive')) {
    return { tag: '403', message: 'Tu cuenta está inactiva. Contacta a un administrador para reactivar el acceso.' };
  }
  if (status === 401 || lower.includes('401') || lower.includes('sesión expirada') || lower.includes('unauthorized')) {
    return { tag: '401', message: 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.' };
  }
  if (status === 429 || lower.includes('429') || lower.includes('rate limit') || lower.includes('demasiadas peticiones')) {
    return { tag: 'RATE_LIMIT', message: 'Has alcanzado el límite temporal de peticiones (429). Espera unos segundos e intenta nuevamente.' };
  }
  if (error?.name === 'TimeoutError' || lower.includes('timeouterror') || lower.includes('tiempo de espera') || lower.includes('timed out')) {
    return { tag: 'TIMEOUT', message: 'Tiempo de espera agotado al conectar con el motor RELIC. Intenta nuevamente.' };
  }
  if (status === 503 || lower.includes('503') || lower.includes('err_connection_refused') || lower.includes('econnrefused') || lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('motor desconectado')) {
    return { tag: '503', message: 'Motor RELIC desconectado. Verifica que el servidor de inferencia esté en ejecución.' };
  }
  return { tag: 'GENERIC', message: rawMsg };
}
