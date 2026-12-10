import React from 'react';
import { Flame, Loader2 } from 'lucide-react';

interface Props {
  isWarmupBlocking: boolean;
  isWarmingUp: boolean;
  engineOnline: boolean;
  onWarmupModel?: () => void;
}

export const CommandInputWarmupPill: React.FC<Props> = ({ isWarmupBlocking, isWarmingUp, engineOnline, onWarmupModel }) => {
  if (isWarmupBlocking) {
    return (
      <button type="button" onClick={onWarmupModel} disabled={isWarmingUp || !onWarmupModel} aria-label="Calentando modelo" title="Calentando modelo" className="inline-flex items-center gap-1.5 px-3 h-9 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium cursor-wait disabled:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt2">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span>Calentando modelo…</span>
      </button>
    );
  }
  if (engineOnline && onWarmupModel) {
    return (
      <button type="button" onClick={onWarmupModel} title="Recalentar el modelo en memoria" aria-label="Recalentar el modelo en memoria" className="inline-flex items-center gap-1.5 px-3 h-9 rounded-full bg-white/[0.04] border border-white/10 hover:border-emerald-500/40 text-emerald-300 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt2">
        <Flame className="w-3.5 h-3.5 shrink-0" />
        <span>Listo</span>
      </button>
    );
  }
  return null;
};
