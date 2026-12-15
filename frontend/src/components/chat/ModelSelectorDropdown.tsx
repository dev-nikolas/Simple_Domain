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
  <div id="model-selector-dropdown" role="listbox" aria-label="Modelos disponibles" className={`absolute right-0 w-68 sm:w-72 max-w-[calc(100vw-1.5rem)] bg-relic-surface-1 border border-relic-border rounded-card p-1.5 z-50 shadow-cyber-panel animate-m3-enter ${dropdownDirection === 'down' ? 'top-full mt-2' : 'bottom-full mb-2'}`}>
    {families.length > 1 && (
      <div className="flex items-center gap-1 px-1 pb-1.5 mb-1 border-b border-relic-border overflow-x-auto">
        {families.map((fam) => (
          <button key={fam} type="button" onClick={() => onSelectFamily(fam)} aria-pressed={fam === currentFamily} className={`px-2.5 py-1 rounded-control text-xs font-medium transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${fam === currentFamily ? 'bg-relic-surface-2 text-relic-text' : 'text-relic-muted hover:text-relic-text hover:bg-relic-surface-hover'}`}>
            {FAMILY_LABELS[fam]}
          </button>
        ))}
      </div>
    )}

    <div className="max-h-56 overflow-y-auto space-y-0.5">
      {visibleModels.length === 0 ? (
        <div className="px-3 py-3 text-center text-xs text-relic-muted">Sin modelos en <code className="font-mono text-relic-text">models/</code></div>
      ) : visibleModels.map((m) => {
        const isSelected = activeModel?.id === m.id;
        return (
          <button key={m.id} type="button" role="option" aria-selected={isSelected} onClick={() => { onClose(); if (!isSelected) onSelectModel(m.id, null); }} className={`w-full text-left px-2.5 py-2 rounded-control transition-colors cursor-pointer flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${isSelected ? 'bg-relic-surface-2 border border-relic-border text-relic-text' : 'hover:bg-relic-surface-2 border border-transparent text-relic-text'}`}>
            <ModelFamilyLogo modelIdOrName={m.displayName || m.id} size={22} padding={2} className="!rounded-control" />
            <span className="text-xs font-medium truncate flex-1">{formatCompactName(m.displayName)}</span>
            <span className="text-xs font-mono text-relic-muted shrink-0">{(m.sizeMB / 1024).toFixed(1)}G</span>
            {isSelected && <Check className="w-3.5 h-3.5 text-relic-text shrink-0" />}
          </button>
        );
      })}
    </div>

    {activeModel && compatibleDrafts.length > 0 && (
      <div className="border-t border-relic-border pt-1.5 mt-1">
        <button type="button" onClick={() => { onClose(); onSelectModel(activeModel.id, activeDraftModelId ? null : compatibleDrafts[0].id); }} aria-pressed={Boolean(activeDraftModelId)} className={`w-full text-left px-2.5 py-1.5 rounded-control text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${activeDraftModelId ? 'bg-relic-danger-subtle text-relic-danger' : 'text-relic-muted hover:bg-relic-surface-2 hover:text-relic-text'}`}>
          <span className="flex items-center gap-1.5 truncate"><Zap className="w-3 h-3 text-relic-muted shrink-0" /><span className="truncate">Draft rápido ({formatCompactName(compatibleDrafts[0].displayName)})</span></span>
          {activeDraftModelId && <Check className="w-3 h-3 text-relic-muted shrink-0" />}
        </button>
      </div>
    )}

    <div className="border-t border-relic-border pt-1.5 mt-1">
      <button type="button" onClick={() => { onClose(); onOpenModelsHub(); }} className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-control text-xs font-medium text-relic-muted hover:text-relic-text hover:bg-relic-surface-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg">
        <Plus className="w-3.5 h-3.5 shrink-0" />
        <span>Administrar modelos</span>
      </button>
    </div>
  </div>
);
