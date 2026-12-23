/**
 * Simple Domain — Parser y Tarjeta de Errores de Chat
 */

import React from 'react';
import { AlertTriangle, Lock, ShieldAlert, WifiOff } from 'lucide-react';
import type { MessageErrorInfo } from '../../types/relic';

export interface ParsedChatError {
  hudCode: string;
  badge: string;
  title: string;
  detail: string;
  actionHint: string;
  tone: 'warn' | 'danger';
  kind: '403' | '401' | '429' | 'RATE_LIMIT' | 'TIMEOUT' | '503' | 'EMPTY_RESPONSE' | 'GENERIC';
}

export function buildChatErrorFromInfo(info: MessageErrorInfo): ParsedChatError {
  const kind = info.kind;
  const detail = info.message.trim();
  if (kind === '403') {
    return {
      hudCode: 'Error 403',
      badge: '403 · Acceso restringido',
      title: 'Acceso restringido',
      detail,
      actionHint: 'Solicita acceso a un administrador o selecciona otro modelo disponible.',
      tone: 'warn',
      kind,
    };
  }
  if (kind === '401') {
    return {
      hudCode: 'Error 401',
      badge: '401 · Sesión expirada',
      title: 'Sesión inválida o expirada',
      detail,
      actionHint: 'Cierra sesión y vuelve a iniciar sesión para continuar.',
      tone: 'warn',
      kind,
    };
  }
  if (kind === '429' || kind === 'RATE_LIMIT') {
    return {
      hudCode: 'Error 429',
      badge: '429 · Límite temporal',
      title: 'Límite de peticiones alcanzado',
      detail,
      actionHint: 'Espera unos segundos antes de enviar una nueva consulta.',
      tone: 'warn',
      kind,
    };
  }
  if (kind === 'TIMEOUT') {
    return {
      hudCode: 'Tiempo agotado',
      badge: 'Timeout',
      title: 'Tiempo de espera agotado',
      detail,
      actionHint: 'El servidor tardó más de lo esperado. Intenta nuevamente en unos segundos.',
      tone: 'warn',
      kind,
    };
  }
  if (kind === '503') {
    return {
      hudCode: 'Error 503',
      badge: '503 · Sin conexión',
      title: 'Servicio temporalmente no disponible',
      detail,
      actionHint: 'No se pudo conectar con el servicio de asistencia. Verifica tu conexión o intenta de nuevo en unos minutos.',
      tone: 'danger',
      kind,
    };
  }
  if (kind === 'EMPTY_RESPONSE') {
    return {
      hudCode: 'Sin respuesta',
      badge: 'Respuesta vacía',
      title: 'No se recibió respuesta',
      detail: detail || 'No se recibió respuesta. Intenta de nuevo.',
      actionHint: 'Reintenta la consulta o verifica el modelo seleccionado.',
      tone: 'warn',
      kind,
    };
  }
  return {
    hudCode: 'Error de inferencia',
    badge: 'Error',
    title: 'Error al generar la respuesta',
    detail,
    actionHint: 'Reintenta la consulta o verifica el estado del modelo seleccionado.',
    tone: 'danger',
    kind: 'GENERIC',
  };
}

export function parseChatError(content: string): ParsedChatError | null {
  const trimmed = content.trim();
  const tagged = trimmed.match(/^\[RELIC_ERROR:(403|401|429|RATE_LIMIT|TIMEOUT|503|EMPTY_RESPONSE|GENERIC)\]\s*(.*)$/s);
  if (tagged) {
    return buildChatErrorFromInfo({
      kind: tagged[1] as MessageErrorInfo['kind'],
      message: tagged[2].trim(),
    });
  }
  if (trimmed.startsWith('[!] Error de RELIC:')) {
    const detail = trimmed.replace(/^\[!\]\s*Error de RELIC:\s*/i, '').trim();
    return buildChatErrorFromInfo({ kind: 'GENERIC', message: detail });
  }
  return null;
}

export const ChatErrorAlert: React.FC<{ parsedError: ParsedChatError }> = ({ parsedError }) => {
  const isWarn = parsedError.tone === 'warn';
  return (
    <div
      role="alert"
      data-error-kind={parsedError.kind}
      className={`rounded-card border p-4 text-xs font-sans min-w-0 max-w-full overflow-hidden ${
        isWarn
          ? 'bg-relic-warn-subtle border-relic-warn/30 text-relic-warn'
          : 'bg-relic-danger-subtle border-relic-danger/40 text-relic-danger'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-relic-border">
        <div className="flex items-center gap-2 min-w-0">
          {(parsedError.kind === '403' || parsedError.kind === '429' || parsedError.kind === 'RATE_LIMIT' || parsedError.kind === 'EMPTY_RESPONSE') && (
            <Lock className="w-4 h-4 text-relic-warn shrink-0" />
          )}
          {(parsedError.kind === '401' || parsedError.kind === 'TIMEOUT') && (
            <ShieldAlert className="w-4 h-4 text-relic-warn shrink-0" />
          )}
          {parsedError.kind === '503' && <WifiOff className="w-4 h-4 text-relic-danger shrink-0" />}
          {parsedError.kind === 'GENERIC' && <AlertTriangle className="w-4 h-4 text-relic-danger shrink-0" />}
          <span className={`text-xs font-semibold truncate ${isWarn ? 'text-relic-warn' : 'text-relic-danger'}`}>
            {parsedError.hudCode}
          </span>
        </div>
        <span className="px-2.5 py-0.5 rounded-badge text-xs font-medium bg-relic-surface-2 border border-relic-border text-relic-text shrink-0">
          {parsedError.badge}
        </span>
      </div>

      <div className="font-semibold text-sm mb-1 text-relic-text">
        {parsedError.title}
      </div>
      <p className="text-xs leading-relaxed text-relic-text mb-2.5 break-words [overflow-wrap:anywhere]">
        {parsedError.detail}
      </p>
      <div className="text-xs text-relic-muted border-t border-relic-border pt-2 leading-relaxed">
        {parsedError.actionHint}
      </div>
    </div>
  );
};
