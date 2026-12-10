import React from 'react';
import { Check, Plus, Zap } from 'lucide-react';
import { InstalledRelicModel } from '../../types/models';
import { ModelFamily, ModelFamilyLogo } from '../models/ModelFamilyLogo';
import { FAMILY_LABELS, formatCompactName } from './modelSelectorUtils';

interface Props {
  families: ModelFamily[];
  currentFamily: ModelFamily;
  visibleModels: InstalledRelicModel[];
  activeModel: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  compatibleDrafts: InstalledRelicModel[];
  dropdownDirection: 'up' | 'down';
  onSelectFamily: (f: ModelFamily) => void;
  onSelectModel: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub: () => void;
  onClose: () => void;
}

export const ModelSelectorDropdown: React.FC<Props> = ({
  families, currentFamily, visibleModels, activeModel, activeDraftModelId, compatibleDrafts, dropdownDirection,
  onSelectFamily, onSelectModel, onOpenModelsHub, onClose,
}) => (
  <div id="model-selector-dropdown" role="listbox" aria-label="Modelos disponibles" className={`absolute right-0 w-68 sm:w-72 max-w-[calc(100vw-1.5rem)] bg-surface border border-white/10 rounded-2xl p-1.5 z-50 shadow-2xl shadow-black/80 animate-m3-enter ${dropdownDirection === 'down' ? 'top-full mt-2' : 'bottom-full mb-2'}`}>
    {families.length > 1 && (
      <div className="flex items-center gap-1 px-1 pb-1.5 mb-1 border-b border-white/10 overflow-x-auto">
        {families.map((fam) => (
          <button key={fam} type="button" onClick={() => onSelectFamily(fam)} aria-pressed={fam === currentFamily} className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${fam === currentFamily ? 'bg-accent-muted text-white' : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'}`}>
            {FAMILY_LABELS[fam]}
          </button>
        ))}
      </div>
    )}

    <div className="max-h-56 overflow-y-auto space-y-0.5">
      {visibleModels.length === 0 ? (
        <div className="px-3 py-3 text-center text-xs text-gray-400">Sin modelos en <code className="font-mono text-gray-300">models/</code></div>
      ) : visibleModels.map((m) => {
        const isSelected = activeModel?.id === m.id;
        return (
          <button key={m.id} type="button" role="option" aria-selected={isSelected} onClick={() => { onClose(); if (!isSelected) onSelectModel(m.id, null); }} className={`w-full text-left px-2.5 py-2 rounded-xl transition-colors cursor-pointer flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${isSelected ? 'bg-accent-muted/18 border border-accent/50 text-white' : 'hover:bg-surface-elevated border border-transparent text-gray-200'}`}>
            <ModelFamilyLogo modelIdOrName={m.displayName || m.id} size={22} className="!rounded-lg !p-0.5" />
            <span className="text-xs font-medium truncate flex-1">{formatCompactName(m.displayName)}</span>
            <span className="text-[10px] font-mono text-gray-400 shrink-0">{(m.sizeMB / 1024).toFixed(1)}G</span>
            {isSelected && <Check className="w-3.5 h-3.5 text-danger shrink-0" />}
          </button>
        );
      })}
    </div>

    {activeModel && compatibleDrafts.length > 0 && (
      <div className="border-t border-white/10 pt-1.5 mt-1">
        <button type="button" onClick={() => { onClose(); onSelectModel(activeModel.id, activeDraftModelId ? null : compatibleDrafts[0].id); }} aria-pressed={Boolean(activeDraftModelId)} className={`w-full text-left px-2.5 py-1.5 rounded-xl text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${activeDraftModelId ? 'bg-accent-muted/15 text-danger-soft' : 'text-gray-400 hover:bg-surface-elevated hover:text-gray-200'}`}>
          <span className="flex items-center gap-1.5 truncate"><Zap className="w-3 h-3 text-danger shrink-0" /><span className="truncate">Draft rápido ({formatCompactName(compatibleDrafts[0].displayName)})</span></span>
          {activeDraftModelId && <Check className="w-3 h-3 text-danger shrink-0" />}
        </button>
      </div>
    )}

    <div className="border-t border-white/10 pt-1.5 mt-1">
      <button type="button" onClick={() => { onClose(); onOpenModelsHub(); }} className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-danger-soft hover:bg-accent-muted/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface">
        <Plus className="w-3.5 h-3.5 shrink-0" />
        <span>Administrar modelos</span>
      </button>
    </div>
  </div>
);
