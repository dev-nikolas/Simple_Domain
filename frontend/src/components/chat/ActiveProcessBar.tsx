/**
 * Simple Domain — Barra de Comandos Activos y Estado de Streaming en Consola
 */

import React, { useEffect, useState } from 'react';
import { Clock, Layers, Loader2, Sparkles, Square, Terminal, Wrench } from 'lucide-react';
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
        badgeClass: 'border-amber-500/50 text-amber-200',
        icon: <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
      };
    case 'processing_prompt':
      return {
        label: isSimple ? 'Preparando respuesta...' : 'Procesando prompt...',
        badgeClass: 'border-cyber-red/50 text-gray-200',
        icon: <Loader2 className="w-3.5 h-3.5 text-cyber-red animate-spin shrink-0" />,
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
        badgeClass: 'border-cyan-500/50 text-cyan-200',
        icon: <Layers className="w-3.5 h-3.5 text-cyan-400 animate-pulse shrink-0" />,
      };
    }
    case 'generating':
      return {
        label: 'Generando respuesta...',
        badgeClass: 'border-cyber-red/50 text-red-100',
        icon: <Sparkles className="w-3.5 h-3.5 text-cyber-red animate-pulse shrink-0" />,
      };
    case 'executing_tool':
      return {
        label: streamState.tool
          ? (isSimple ? `Usando conector: ${streamState.tool}` : `Ejecutando herramienta: ${streamState.tool}`)
          : (isSimple ? 'Usando un conector...' : 'Ejecutando herramienta...'),
        badgeClass: 'border-cyber-red/50 text-gray-200',
        icon: <Wrench className="w-3.5 h-3.5 text-cyber-red animate-spin shrink-0" />,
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
    <div className="max-w-4xl w-full mx-auto px-3 sm:px-6 pt-1 space-y-1">
      {stateDisplay && (
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0d1019] border text-xs font-mono ${stateDisplay.badgeClass}`}
          role="status"
          aria-live="polite"
        >
          {stateDisplay.icon}
          <span className="truncate">{stateDisplay.label}</span>
        </div>
      )}
      {procs.map((p) => (
        <div
          key={p.id}
          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0d1019] border border-cyber-red/50 text-xs font-mono text-gray-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-3.5 h-3.5 text-cyber-red animate-spin shrink-0" />
            {!isSimple && <Terminal className="w-3.5 h-3.5 text-gray-400 shrink-0" />}
            <span className="truncate">{isSimple ? 'Proceso en ejecución' : p.command}</span>
            {!isSimple && <span className="text-[10px] text-gray-500 shrink-0">{(p.elapsedMs / 1000).toFixed(1)}s</span>}
          </div>
          <button
            type="button"
            onClick={() => void stopProc(p.id)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/70 hover:bg-red-900 border border-red-500/40 text-red-200 text-[10px] font-bold cursor-pointer shrink-0"
          >
            <Square className="w-2.5 h-2.5" />
            <span>Detener</span>
          </button>
        </div>
      ))}
    </div>
  );
};
