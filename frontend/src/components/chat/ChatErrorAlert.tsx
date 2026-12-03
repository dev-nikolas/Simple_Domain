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
        hudCode: 'ERR_HUD_403 // SUBSCRIPTION_LOCK',
        badge: '403 // CUENTA INACTIVA',
        title: 'ACCESO RESTRINGIDO — PLAN CLOUD REQUERIDO',
        detail,
        actionHint: 'PROTOCOLO: Activa un plan Cloud Pro/Enterprise en /plans o usa un modelo local .relic.',
        tone: 'amber',
        kind,
      };
    }
    if (kind === '401') {
      return {
        hudCode: 'ERR_HUD_401 // AUTH_TOKEN_EXPIRED',
        badge: '401 // SESIÓN EXPIRADA',
        title: 'CREDENCIALES INVÁLIDAS O TOKEN EXPIRADO',
        detail,
        actionHint: 'PROTOCOLO: Cierra sesión y vuelve a autenticarte en el Control Plane.',
        tone: 'orange',
        kind,
      };
    }
    if (kind === '429' || kind === 'RATE_LIMIT') {
      return {
        hudCode: 'ERR_HUD_429 // RATE_LIMITED',
        badge: '429 // LÍMITE TEMPORAL',
        title: 'LÍMITE DE PETICIONES ALCANZADO',
        detail,
        actionHint: 'PROTOCOLO: Espera unos segundos antes de enviar una nueva consulta.',
        tone: 'amber',
        kind,
      };
    }
    if (kind === 'TIMEOUT') {
      return {
        hudCode: 'ERR_HUD_504 // STREAM_TIMEOUT',
        badge: 'TIMEOUT // SIN RESPUESTA',
        title: 'TIEMPO DE ESPERA AGOTADO EN CONEXIÓN',
        detail,
        actionHint: 'PROTOCOLO: Verifica el estado del servidor e intenta nuevamente.',
        tone: 'orange',
        kind,
      };
    }
    if (kind === '503') {
      return {
        hudCode: 'ERR_HUD_503 // ENGINE_LINK_DOWN',
        badge: '503 // MOTOR DESCONECTADO',
        title: 'ENLACE CON MOTOR C99 RELIC INTERRUMPIDO',
        detail,
        actionHint: 'PROTOCOLO: Verifica que relic_cli (:8080) o el Gateway (:3000) estén en ejecución.',
        tone: 'red',
        kind,
      };
    }
    return {
      hudCode: 'ERR_HUD_500 // INFERENCE_FAULT',
      badge: 'SYS_ERR // FALLO DE INFERENCIA',
      title: 'ANOMALÍA EN PIPELINE DE INFERENCIA RELIC',
      detail,
      actionHint: 'PROTOCOLO: Reintenta la consulta o verifica el estado del modelo .relic cargado.',
      tone: 'crimson',
      kind: 'GENERIC',
    };
  }
  if (trimmed.startsWith('[!] Error de RELIC:')) {
    const detail = trimmed.replace(/^\[!\]\s*Error de RELIC:\s*/i, '').trim();
    return {
      hudCode: 'ERR_HUD_500 // INFERENCE_FAULT',
      badge: 'SYS_ERR // FALLO DE INFERENCIA',
      title: 'ANOMALÍA EN PIPELINE DE INFERENCIA RELIC',
      detail,
      actionHint: 'PROTOCOLO: Reintenta la consulta o verifica el estado del modelo .relic cargado.',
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
        <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyber-red">
          /// {parsedError.hudCode}
        </span>
      </div>
      <span className="px-2 py-0.5 rounded-none text-[10px] font-mono font-bold uppercase tracking-wider bg-black/50 border border-white/15">
        [{parsedError.badge}]
      </span>
    </div>

    <div className="font-tech font-bold uppercase tracking-wider text-sm mb-1 text-white">
      {parsedError.title}
    </div>
    <p className="text-[12px] font-sans leading-relaxed text-gray-200 mb-2">
      {parsedError.detail}
    </p>
    <div className="text-[10px] font-mono text-gray-400 border-t border-white/10 pt-1.5">
      /// {parsedError.actionHint}
    </div>
  </div>
);
