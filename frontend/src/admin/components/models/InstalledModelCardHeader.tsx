/**
 * Simple Domain — Cabecera informativa de la tarjeta de modelo instalado.
 */

import React from 'react';
import { Circle } from 'lucide-react';
import { InstalledRelicModel } from '../../../types/models';
import { ModelFamilyLogo } from '../../../components/models/ModelFamilyLogo';

interface InstalledModelCardHeaderProps {
  model: InstalledRelicModel;
  isActive: boolean;
  isDraft: boolean;
  isPublished: boolean;
  hasPublishToggle: boolean;
}

export const InstalledModelCardHeader: React.FC<InstalledModelCardHeaderProps> = ({
  model: m,
  isActive,
  isDraft,
  isPublished,
  hasPublishToggle,
}) => (
  <div className="flex items-start gap-3.5 min-w-0">
    <ModelFamilyLogo modelIdOrName={`${m.id} ${m.displayName}`} size={44} />
    <div className="space-y-1.5 min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm sm:text-base font-sans font-semibold text-white">{m.displayName}</span>
        <span className="text-[11px] font-mono text-gray-400">{(m.sizeMB / 1024).toFixed(2)} GB</span>
        {isActive ? (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/45 text-emerald-300 text-[10px] font-medium flex items-center gap-1">
            <Circle className="w-2 h-2 fill-emerald-400 text-emerald-400" />
            Activo
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-400 text-[10px] font-mono">
            INACTIVO
          </span>
        )}
        {isDraft && (
          <span className="px-2 py-0.5 rounded-full bg-amber-950/50 border border-amber-500/40 text-amber-300 text-[10px] font-mono font-bold">
            ACELERADOR
          </span>
        )}
        {hasPublishToggle && (
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
              isPublished ? 'bg-cyan-950/60 border-cyan-500/45 text-cyan-300' : 'bg-zinc-900/80 border-zinc-700 text-gray-400'
            }`}
          >
            {isPublished ? 'Publicado' : 'Solo Admin'}
          </span>
        )}
      </div>
      <div className="text-[11px] font-mono text-gray-500 truncate select-text">{m.relativePath}</div>
    </div>
  </div>
);
