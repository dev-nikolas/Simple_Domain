/**
 * Simple Domain — Selector de Modelos Compacto (Integrado en CommandInput)
 * Agrupado por familia (Qwen, Llama, etc.), sin texto promocional innecesario.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Cpu, Loader2 } from 'lucide-react';
import { InstalledRelicModel } from '../../types/models';
import { detectModelFamily, ModelFamily, ModelFamilyLogo } from '../models/ModelFamilyLogo';
import { ModelSelectorDropdown } from './ModelSelectorDropdown';
import { formatCompactName } from './modelSelectorUtils';

interface ModelSelectorProps {
  models: InstalledRelicModel[];
  activeModel: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  isSwitching?: boolean;
  onSelectModel: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub: () => void;
  dropdownDirection?: 'up' | 'down';
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models, activeModel, activeDraftModelId = null, isSwitching = false, onSelectModel, onOpenModelsHub, dropdownDirection = 'up',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedFamily, setSelectedFamily] = useState<ModelFamily | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsOpen(false); };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClickOutside); };
  }, [isOpen]);

  const grouped = useMemo(() => {
    const map = new Map<ModelFamily, InstalledRelicModel[]>();
    for (const m of models) {
      const fam = detectModelFamily(m.displayName || m.id);
      const list = map.get(fam) || [];
      list.push(m);
      map.set(fam, list);
    }
    return map;
  }, [models]);

  const families = useMemo(() => Array.from(grouped.keys()), [grouped]);
  const activeFam = activeModel ? detectModelFamily(activeModel.displayName || activeModel.id) : families[0] || 'qwen';
  const currentFamily = selectedFamily && grouped.has(selectedFamily) ? selectedFamily : activeFam;
  const visibleModels = grouped.get(currentFamily) || models;
  const compatibleDrafts = activeModel ? models.filter((m) => m.id !== activeModel.id && m.vocabSize === activeModel.vocabSize && m.hiddenDim < activeModel.hiddenDim) : [];
  const shortLabel = activeModel ? formatCompactName(activeModel.displayName).slice(0, 22) : 'Sin modelo';

  return (
    <div className="relative font-sans select-none min-w-0" ref={containerRef}>
      <button type="button" onClick={() => setIsOpen((prev) => !prev)} disabled={isSwitching} aria-haspopup="listbox" aria-expanded={isOpen} aria-controls="model-selector-dropdown" aria-label="Cambiar modelo activo" title="Cambiar modelo activo" className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-full bg-surface hover:bg-surface-elevated border border-white/10 hover:border-white/20 text-gray-100 text-xs font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:scale-[0.98] max-w-[180px] sm:max-w-[240px] min-w-0">
        {isSwitching ? <Loader2 className="w-4 h-4 text-danger animate-spin shrink-0" /> : activeModel ? <ModelFamilyLogo modelIdOrName={activeModel.displayName || activeModel.id} size={22} className="!rounded-full !p-0.5" /> : <Cpu className="w-4 h-4 text-danger shrink-0" />}
        <span className="truncate font-medium tracking-tight">{shortLabel}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-150 shrink-0 ${isOpen ? 'rotate-180 text-white' : ''}`} />
      </button>

      {isOpen && (
        <ModelSelectorDropdown
          families={families}
          currentFamily={currentFamily}
          visibleModels={visibleModels}
          activeModel={activeModel}
          activeDraftModelId={activeDraftModelId}
          compatibleDrafts={compatibleDrafts}
          dropdownDirection={dropdownDirection}
          onSelectFamily={setSelectedFamily}
          onSelectModel={onSelectModel}
          onOpenModelsHub={onOpenModelsHub}
          onClose={() => setIsOpen(false)}
        />
      )}
    </div>
  );
};

export default ModelSelector;
