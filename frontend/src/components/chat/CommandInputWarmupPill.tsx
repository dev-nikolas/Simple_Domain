import React from 'react';
import { Loader2 } from 'lucide-react';

interface Props {
  isWarmupBlocking: boolean;
  isWarmingUp: boolean;
  engineOnline: boolean;
  onWarmupModel?: () => void;
}

export const CommandInputWarmupPill: React.FC<Props> = ({ isWarmupBlocking, isWarmingUp, onWarmupModel }) => {
  if (!isWarmupBlocking) return null;

  return (
    <button
      type="button"
      onClick={onWarmupModel}
      disabled={isWarmingUp || !onWarmupModel}
      aria-label="Precargando modelo"
      title="Precargando modelo"
      className="inline-flex items-center gap-1.5 px-3 h-9 rounded-control bg-relic-warn-subtle border border-transparent text-relic-warn text-xs font-medium cursor-wait disabled:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent"
    >
      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
      <span>Precargando modelo…</span>
    </button>
  );
};
