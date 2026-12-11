/**
 * Simple Domain — Barra de Comandos Activos y Estado de Streaming en Consola
 */

import React, { useEffect, useState } from 'react';
import { Clock, Layers, Loader2, Square, Terminal, Wrench } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import { ChatStreamStateInfo } from '../../types/relic';
import { useUiMode } from '../../context/UiModeContext';

interface ActiveProc {
  id: string;
  name: string;
  command: string;
  elapsedMs: number;
}

interface ActiveProcessBarProps {
  streamState?: ChatStreamStateInfo;
}

function getStreamStateDisplay(streamState: ChatStreamStateInfo | undefined, isSimple: boolean): {
  label: string;
  badgeClass: string;
  icon: React.ReactNode;
} | null {
  if (!streamState) return null;
  switch (streamState.state) {
    case 'queued':
      return {
        label:
          typeof streamState.position === 'number'
            ? (isSimple ? `Tu solicitud está en cola (#${streamState.position})` : `En cola (posición #${streamState.position})`)
            : (isSimple ? 'Tu solicitud está en cola...' : 'En cola...'),
        badgeClass: 'border-amber-500/35 text-amber-200',
        icon: <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
      };
    case 'processing_prompt':
      return {
        label: isSimple ? 'Preparando respuesta...' : 'Procesando prompt...',
        badgeClass: 'border-accent/40 text-gray-200',
        icon: <Loader2 className="w-3.5 h-3.5 text-danger animate-spin shrink-0" />,
      };
    case 'compacting': {
      const pct =
        typeof streamState.usageRatio === 'number'
          ? Math.round(streamState.usageRatio <= 1 ? streamState.usageRatio * 100 : streamState.usageRatio)
          : null;
      return {
        label: isSimple
          ? 'Organizando el contexto...'
          : (pct !== null ? `Compactando contexto (${pct}%)...` : 'Compactando contexto...'),
        badgeClass: 'border-cyan-500/35 text-cyan-200',
        icon: <Layers className="w-3.5 h-3.5 text-cyan-400 animate-pulse shrink-0" />,
      };
    }
    case 'generating':
      return {
        label: isSimple ? 'Generando respuesta...' : 'Generando respuesta...',
        badgeClass: 'border-accent/40 text-gray-200',
        icon: <Loader2 className="w-3.5 h-3.5 text-danger animate-spin shrink-0" />,
      };
    case 'executing_tool':
      return {
        label: streamState.tool
          ? (isSimple ? `Usando conector: ${streamState.tool}` : `Ejecutando herramienta: ${streamState.tool}`)
          : (isSimple ? 'Usando un conector...' : 'Ejecutando herramienta...'),
        badgeClass: 'border-accent/40 text-gray-200',
        icon: <Wrench className="w-3.5 h-3.5 text-danger animate-spin shrink-0" />,
      };
    default:
      return null;
  }
}

export const ActiveProcessBar: React.FC<ActiveProcessBarProps> = ({ streamState }) => {
  const [procs, setProcs] = useState<ActiveProc[]>([]);
  const { isSimple } = useUiMode();
  const stateDisplay = getStreamStateDisplay(streamState, isSimple);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    const poll = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await fetch(buildApiUrl('/v1/tools/active'), { cache: 'no-store' });
        if (res.ok && alive) {
          const data = await res.json();
          setProcs(Array.isArray(data.processes) ? data.processes : []);
        }
      } catch {
        /* ignorar */
      }
    };

    const stopPolling = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };

    const startPolling = () => {
      if (timer || !alive) return;
      void poll();
      timer = setInterval(poll, 2000);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopPolling();
      } else {
        startPolling();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (document.visibilityState !== 'hidden') {
      startPolling();
    }

    return () => {
      alive = false;
      stopPolling();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  if (!stateDisplay && procs.length === 0) return null;

  const stopProc = async (id: string) => {
    await fetch(buildApiUrl(`/v1/tools/active/${encodeURIComponent(id)}/kill`), { method: 'POST' }).catch(() => {});
    setProcs((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="max-w-4xl w-full min-w-0 mx-auto px-3 sm:px-6 pt-2 space-y-1.5 font-sans">
      {stateDisplay && (
        <div
          className={`flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-surface border text-xs min-w-0 ${stateDisplay.badgeClass}`}
          role="status"
          aria-live="polite"
        >
          {stateDisplay.icon}
          <span className="truncate font-medium">{stateDisplay.label}</span>
        </div>
      )}
      {procs.map((p) => (
        <div
          key={p.id}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-surface border border-accent/40 text-xs text-gray-200 min-w-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-3.5 h-3.5 text-danger animate-spin shrink-0" />
            {!isSimple && <Terminal className="w-3.5 h-3.5 text-gray-400 shrink-0" />}
            <span className={`truncate ${isSimple ? 'font-sans font-medium' : 'font-mono text-[11px]'}`}>
              {isSimple ? 'Proceso en ejecución' : p.command}
            </span>
            {!isSimple && (
              <span className="text-[11px] font-mono text-gray-400 shrink-0">
                {(p.elapsedMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void stopProc(p.id)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 sm:py-1 min-h-[44px] sm:min-h-[30px] rounded-full bg-accent-muted/20 hover:bg-accent-muted border border-accent/45 text-red-100 text-xs font-medium transition-colors cursor-pointer shrink-0"
          >
            <Square className="w-3 h-3 shrink-0" />
            <span>Detener</span>
          </button>
        </div>
      ))}
    </div>
  );
};
