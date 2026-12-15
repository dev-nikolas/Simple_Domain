/**
 * Simple Domain — Parser y Tarjeta de Errores de Chat
 */

import React from 'react';
import { AlertTriangle, Lock, ShieldAlert, WifiOff } from 'lucide-react';

export interface ParsedChatError {
  hudCode: string;
  badge: string;
  title: string;
  detail: string;
  actionHint: string;
  tone: 'amber' | 'red' | 'orange' | 'crimson';
  kind: '403' | '401' | '429' | 'RATE_LIMIT' | 'TIMEOUT' | '503' | 'GENERIC';
}

export function parseChatError(content: string): ParsedChatError | null {
  const trimmed = content.trim();
  const tagged = trimmed.match(/^\[RELIC_ERROR:(403|401|429|RATE_LIMIT|TIMEOUT|503|GENERIC)\]\s*(.*)$/s);
  if (tagged) {
    const kind = tagged[1] as ParsedChatError['kind'];
    const detail = tagged[2].trim();
    if (kind === '403') {
      return {
        hudCode: 'Error 403',
        badge: '403 · Cuenta inactiva',
        title: 'Acceso restringido',
        detail,
        actionHint: 'Solicita acceso a proveedores cloud a un administrador o usa un modelo local .relic.',
        tone: 'amber',
        kind,
      };
    }
    if (kind === '401') {
      return {
        hudCode: 'Error 401',
        badge: '401 · Sesión expirada',
        title: 'Sesión inválida o expirada',
        detail,
        actionHint: 'Cierra sesión y vuelve a autenticarte.',
        tone: 'orange',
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
        tone: 'amber',
        kind,
      };
    }
    if (kind === 'TIMEOUT') {
      return {
        hudCode: 'Error de tiempo de espera',
        badge: 'Timeout',
        title: 'Tiempo de espera agotado',
        detail,
        actionHint: 'Verifica el estado del servidor e intenta nuevamente.',
        tone: 'orange',
        kind,
      };
    }
    if (kind === '503') {
      return {
        hudCode: 'Error 503',
        badge: '503 · Motor desconectado',
        title: 'No se pudo conectar con el motor',
        detail,
        actionHint: 'Verifica que el motor (relic_cli :8080) o el gateway (:3000) estén en ejecución.',
        tone: 'red',
        kind,
      };
    }
    return {
      hudCode: 'Error de inferencia',
      badge: 'Error',
      title: 'Error al generar la respuesta',
      detail,
      actionHint: 'Reintenta la consulta o verifica el estado del modelo cargado.',
      tone: 'crimson',
      kind: 'GENERIC',
    };
  }
  if (trimmed.startsWith('[!] Error de RELIC:')) {
    const detail = trimmed.replace(/^\[!\]\s*Error de RELIC:\s*/i, '').trim();
    return {
      hudCode: 'Error de inferencia',
      badge: 'Error',
      title: 'Error al generar la respuesta',
      detail,
      actionHint: 'Reintenta la consulta o verifica el estado del modelo cargado.',
      tone: 'crimson',
      kind: 'GENERIC',
    };
  }
  return null;
}

export const ChatErrorAlert: React.FC<{ parsedError: ParsedChatError }> = ({ parsedError }) => (
  <div
    role="alert"
    data-error-kind={parsedError.kind}
    className={`rounded-card border p-4 text-xs font-sans min-w-0 max-w-full overflow-hidden ${
      parsedError.kind === '403' || parsedError.kind === '429' || parsedError.kind === 'RATE_LIMIT'
        ? 'bg-relic-warn-subtle border-transparent text-relic-warn'
        : parsedError.kind === '401' || parsedError.kind === 'TIMEOUT'
        ? 'bg-orange-950/30 border-orange-500/35 text-orange-100'
        : parsedError.kind === '503'
        ? 'bg-relic-danger-subtle border-relic-danger/40 text-relic-danger'
        : 'bg-relic-danger-subtle border-relic-danger/40 text-relic-danger'
    }`}
  >
    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-relic-border">
      <div className="flex items-center gap-2 min-w-0">
        {(parsedError.kind === '403' || parsedError.kind === '429' || parsedError.kind === 'RATE_LIMIT') && (
          <Lock className="w-4 h-4 text-relic-warn shrink-0" />
        )}
        {(parsedError.kind === '401' || parsedError.kind === 'TIMEOUT') && (
          <ShieldAlert className="w-4 h-4 text-orange-400 shrink-0" />
        )}
        {parsedError.kind === '503' && <WifiOff className="w-4 h-4 text-relic-danger shrink-0" />}
        {parsedError.kind === 'GENERIC' && <AlertTriangle className="w-4 h-4 text-relic-danger shrink-0" />}
        <span className="text-xs font-semibold text-relic-danger truncate">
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
