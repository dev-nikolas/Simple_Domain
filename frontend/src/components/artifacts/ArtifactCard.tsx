import React from 'react';
import { Code2, ChevronRight } from 'lucide-react';
import type { ChatArtifact } from './artifactTypes';

interface ArtifactCardProps {
  artifact: ChatArtifact;
  isActive: boolean;
  onOpen: (artifact: ChatArtifact) => void;
}

export const ArtifactCard: React.FC<ArtifactCardProps> = ({ artifact, isActive, onOpen }) => {
  const langBadge = (artifact.language || 'TXT').toUpperCase();

  return (
    <button
      type="button"
      data-testid="artifact-card"
      onClick={() => onOpen(artifact)}
      className={`my-3 w-full max-w-md flex items-center justify-between gap-3 px-4 py-3 rounded-card border text-left transition-all duration-200 cursor-pointer group ${
        isActive
          ? 'bg-relic-surface-2 border-relic-border-strong'
          : 'bg-relic-surface-1 border-relic-border hover:bg-relic-surface-2'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-control bg-relic-surface-2 border border-relic-border flex items-center justify-center shrink-0">
          <Code2 className="w-4 h-4 text-relic-muted" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-relic-text truncate">{artifact.title}</div>
          <div className="text-xs text-relic-muted truncate font-sans">
            Código · {langBadge} · {artifact.lineCount} {artifact.lineCount === 1 ? 'línea' : 'líneas'}
          </div>
        </div>
      </div>

      <span className="flex items-center gap-1 text-xs font-medium text-relic-muted group-hover:translate-x-0.5 transition-transform shrink-0">
        <span className="hidden sm:inline">{isActive ? 'Abierto' : 'Abrir'}</span>
        <ChevronRight className="w-4 h-4" />
      </span>
    </button>
  );
};
