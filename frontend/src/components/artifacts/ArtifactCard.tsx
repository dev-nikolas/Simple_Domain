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
      onClick={() => onOpen(artifact)}
      className={`my-3 w-full max-w-md flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-left transition-all duration-200 cursor-pointer group ${
        isActive
          ? 'bg-surface-raised border-accent/60 shadow-cyber-red-sm'
          : 'bg-surface border-white/10 hover:border-accent/45 hover:bg-surface-raised'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-accent-muted/15 border border-accent/30 flex items-center justify-center shrink-0">
          <Code2 className="w-4 h-4 text-accent-soft" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-gray-100 truncate">{artifact.title}</div>
          <div className="text-xs text-gray-400 truncate font-sans">
            Código · {langBadge} · {artifact.lineCount} {artifact.lineCount === 1 ? 'línea' : 'líneas'}
          </div>
        </div>
      </div>

      <span className="flex items-center gap-1 text-xs font-medium text-accent-soft group-hover:translate-x-0.5 transition-transform shrink-0">
        <span className="hidden sm:inline">{isActive ? 'Abierto' : 'Abrir'}</span>
        <ChevronRight className="w-4 h-4" />
      </span>
    </button>
  );
};
