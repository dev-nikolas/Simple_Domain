/**
 * Simple Domain — Barra de Comandos Activos y Estado de Streaming en Consola
 */

import React, { useEffect, useState } from 'react';
import { AlertCircle, Clock, Layers, Loader2, Square, Terminal, Wrench } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import { ChatStreamStateInfo } from '../../types/relic';
import { useUiMode } from '../../context/UiModeContext';

interface ActiveProc { id: string; name: string; command: string; elapsedMs: number; }
interface ActiveProcessBarProps { streamState?: ChatStreamStateInfo; isGenerating?: boolean; }

function authHeader(): Record<string, string> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('sd_cp_token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function getStreamStateDisplay(streamState: ChatStreamStateInfo | undefined, isSimple: boolean): {
  label: string; badgeClass: string; icon: React.ReactNode;
} | null {
  if (!streamState) return null;
  switch (streamState.state) {
    case 'queued':
      return {
        label: typeof streamState.position === 'number'
          ? (isSimple ? `Tu solicitud está en cola (#${streamState.position})` : `En cola (posición #${streamState.position})`)
          : (isSimple ? 'Tu solicitud está en cola...' : 'En cola...'),
        badgeClass: 'border-transparent text-relic-warn',
        icon: <Clock className="w-3.5 h-3.5 text-relic-warn shrink-0" />,
      };
    case 'processing_prompt':
      return { label: isSimple ? 'Preparando respuesta...' : 'Procesando prompt...', badgeClass: 'border-relic-border text-relic-text', icon: <Loader2 className="w-3.5 h-3.5 text-relic-muted animate-spin shrink-0" /> };
    case 'compacting': {
      const pct = typeof streamState.usageRatio === 'number' ? Math.round(streamState.usageRatio <= 1 ? streamState.usageRatio * 100 : streamState.usageRatio) : null;
      return {
        label: isSimple ? 'Organizando el contexto...' : (pct !== null ? `Compactando contexto (${pct}%)...` : 'Compactando contexto...'),
        badgeClass: 'border-relic-border text-relic-text',
        icon: <Layers className="w-3.5 h-3.5 text-relic-muted animate-pulse shrink-0" />,
      };
    }
    case 'generating':
      return { label: 'Generando respuesta...', badgeClass: 'border-relic-border text-relic-text', icon: <Loader2 className="w-3.5 h-3.5 text-relic-muted animate-spin shrink-0" /> };
    case 'executing_tool':
      return {
        label: streamState.tool ? (isSimple ? 'Ejecutando una acción...' : `Ejecutando herramienta: ${streamState.tool}`) : (isSimple ? 'Ejecutando una acción...' : 'Ejecutando herramienta...'),
        badgeClass: 'border-relic-border text-relic-text',
        icon: <Wrench className="w-3.5 h-3.5 text-relic-muted animate-spin shrink-0" />,
      };
    default:
      return null;
  }
}

export const ActiveProcessBar: React.FC<ActiveProcessBarProps> = ({ streamState, isGenerating = false }) => {
  const [procs, setProcs] = useState<ActiveProc[]>([]);
  const [stopError, setStopError] = useState<string | null>(null);
  const { isSimple } = useUiMode();
  const stateDisplay = getStreamStateDisplay(streamState, isSimple);
  const shouldPoll = isGenerating || streamState?.state === 'executing_tool';

  useEffect(() => {
    if (!shouldPoll) { setProcs([]); return; }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let activeController: AbortController | null = null;
    let backoffMs = 2000;

    const scheduleNext = (delay: number) => {
      if (!alive || document.visibilityState === 'hidden') return;
      timer = setTimeout(() => { void poll(); }, delay);
    };

    const poll = async () => {
      if (!alive || document.visibilityState === 'hidden') return;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const res = await fetch(buildApiUrl('/v1/tools/active'), { cache: 'no-store', headers: authHeader(), signal: controller.signal });
        if (!alive || controller.signal.aborted) return;
        if (res.status === 429 || res.status === 503) {
          backoffMs = Math.min(backoffMs * 2, 30000);
          scheduleNext(backoffMs);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (alive) setProcs(Array.isArray(data.processes) ? data.processes : []);
          backoffMs = 2000;
        }
      } catch {
        if (!alive || controller.signal.aborted) return;
        backoffMs = Math.min(backoffMs * 2, 30000);
      }
      scheduleNext(backoffMs);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (timer) { clearTimeout(timer); timer = null; }
        activeController?.abort();
      } else { backoffMs = 2000; void poll(); }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (document.visibilityState !== 'hidden') void poll();
    return () => { alive = false; if (timer) clearTimeout(timer); activeController?.abort(); document.removeEventListener('visibilitychange', onVisibilityChange); };
  }, [shouldPoll]);

  if (!stateDisplay && procs.length === 0 && !stopError) return null;

  const stopProc = async (id: string) => {
    setStopError(null);
    try {
      const res = await fetch(buildApiUrl(`/v1/tools/active/${encodeURIComponent(id)}/kill`), { method: 'POST', headers: authHeader(), signal: AbortSignal.timeout(10000) });
      if (!res.ok) { setStopError(`No se pudo detener el proceso (${res.status}).`); return; }
      setProcs((prev) => prev.filter((p) => p.id !== id));
    } catch { setStopError('No se pudo conectar para detener el proceso.'); }
  };

  return (
    <div className="max-w-4xl w-full min-w-0 mx-auto px-3 sm:px-6 pt-2 space-y-1.5 font-sans">
      {stopError && (
        <div role="alert" className="flex items-center gap-2 px-4 py-2 rounded-card bg-relic-danger-subtle border border-relic-danger/40 text-xs text-relic-danger">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{stopError}</span>
        </div>
      )}
      {stateDisplay && (
        <div className={`flex items-center gap-2.5 px-4 py-2 rounded-card bg-relic-surface-1 border text-xs min-w-0 ${stateDisplay.badgeClass}`} role="status" aria-live="polite">
          {stateDisplay.icon}
          <span className="truncate font-medium">{stateDisplay.label}</span>
        </div>
      )}
      {procs.map((p) => (
        <div key={p.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2 rounded-card bg-relic-surface-1 border border-relic-border text-xs text-relic-text min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-3.5 h-3.5 text-relic-muted animate-spin shrink-0" />
            {!isSimple && <Terminal className="w-3.5 h-3.5 text-relic-muted shrink-0" />}
            <span className={`truncate ${isSimple ? 'font-sans font-medium' : 'font-mono text-xs'}`}>{isSimple ? 'Proceso en ejecución' : p.command}</span>
            {!isSimple && <span className="text-xs font-mono text-relic-muted shrink-0">{(p.elapsedMs / 1000).toFixed(1)}s</span>}
          </div>
          <button type="button" onClick={() => void stopProc(p.id)} className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-1.5 sm:py-1 min-h-[44px] sm:min-h-[30px] rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border text-relic-text text-xs font-medium transition-colors cursor-pointer shrink-0">
            <Square className="w-3 h-3 shrink-0" />
            <span>Detener</span>
          </button>
        </div>
      ))}
    </div>
  );
};
