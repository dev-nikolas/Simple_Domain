/**
 * Simple Domain — Barra de Comandos Activos en Consola (< 70 líneas, SRP)
 */

import React, { useEffect, useState } from 'react';
import { Loader2, Square, Terminal } from 'lucide-react';
import { buildApiUrl } from '../../../config/endpoints';

interface ActiveProc {
  id: string;
  name: string;
  command: string;
  elapsedMs: number;
}

export const ActiveProcessBar: React.FC = () => {
  const [procs, setProcs] = useState<ActiveProc[]>([]);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch(buildApiUrl('/v1/tools/active'), { cache: 'no-store' });
        if (res.ok && alive) {
          const data = await res.json();
          setProcs(Array.isArray(data.processes) ? data.processes : []);
        }
      } catch { /* ignorar */ }
    };
    void poll();
    const timer = setInterval(poll, 2000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  if (procs.length === 0) return null;

  const stopProc = async (id: string) => {
    await fetch(buildApiUrl(`/v1/tools/active/${encodeURIComponent(id)}/kill`), { method: 'POST' }).catch(() => {});
    setProcs((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="max-w-4xl w-full mx-auto px-3 sm:px-6 pt-1 space-y-1">
      {procs.map((p) => (
        <div
          key={p.id}
          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0d1019] border border-cyber-red/50 text-xs font-mono text-gray-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-3.5 h-3.5 text-cyber-red animate-spin shrink-0" />
            <Terminal className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span className="truncate">{p.command}</span>
            <span className="text-[10px] text-gray-500 shrink-0">{(p.elapsedMs / 1000).toFixed(1)}s</span>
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
