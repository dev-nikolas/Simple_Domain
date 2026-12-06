/**
 * Simple Domain — Parser y Tarjeta HUD de Errores de Chat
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
        actionHint: 'Activa un plan Cloud Pro/Enterprise en /plans o usa un modelo local .relic.',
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
    className={`rounded-none cut-corner-sm border border-l-4 p-3.5 text-xs font-mono relative ${
      parsedError.kind === '403' || parsedError.kind === '429' || parsedError.kind === 'RATE_LIMIT'
        ? 'bg-amber-950/25 border-amber-500/40 border-l-amber-400 text-amber-100'
        : parsedError.kind === '401' || parsedError.kind === 'TIMEOUT'
        ? 'bg-orange-950/25 border-orange-500/40 border-l-orange-400 text-orange-100'
        : parsedError.kind === '503'
        ? 'bg-red-950/30 border-cyber-red/50 border-l-cyber-red text-red-100'
        : 'bg-[#160910] border-rose-500/40 border-l-rose-500 text-rose-100'
    }`}
  >
    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
      <div className="flex items-center gap-2">
        {(parsedError.kind === '403' || parsedError.kind === '429' || parsedError.kind === 'RATE_LIMIT') && (
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
        )}
        {(parsedError.kind === '401' || parsedError.kind === 'TIMEOUT') && (
          <ShieldAlert className="w-4 h-4 text-orange-400 shrink-0" />
        )}
        {parsedError.kind === '503' && <WifiOff className="w-4 h-4 text-cyber-red shrink-0" />}
        {parsedError.kind === 'GENERIC' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
        <span className="text-[10px] font-mono font-semibold tracking-wide text-cyber-red">
          {parsedError.hudCode}
        </span>
      </div>
      <span className="px-2 py-0.5 rounded-none text-[10px] font-mono font-semibold tracking-wide bg-black/50 border border-white/15">
        {parsedError.badge}
      </span>
    </div>

    <div className="font-semibold text-sm mb-1 text-white">
      {parsedError.title}
    </div>
    <p className="text-[12px] font-sans leading-relaxed text-gray-200 mb-2 break-words [overflow-wrap:anywhere]">
      {parsedError.detail}
    </p>
    <div className="text-[10px] font-mono text-gray-400 border-t border-white/10 pt-1.5">
      {parsedError.actionHint}
    </div>
  </div>
);
