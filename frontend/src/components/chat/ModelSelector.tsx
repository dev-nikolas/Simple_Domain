/**
 * Simple Domain — Selector de Modelos Compacto (Integrado en CommandInput)
 * Agrupado por familia (Qwen, Llama, etc.), sin texto promocional innecesario.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronDown, Check, Cpu, Plus, Loader2, Zap } from 'lucide-react';
import { InstalledRelicModel } from '../../types/models';
import { detectModelFamily, ModelFamily, ModelFamilyLogo } from '../models/ModelFamilyLogo';

interface ModelSelectorProps {
  models: InstalledRelicModel[];
  activeModel: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  isSwitching?: boolean;
  onSelectModel: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub: () => void;
  dropdownDirection?: 'up' | 'down';
}

const FAMILY_LABELS: Record<ModelFamily, string> = {
  qwen: 'Qwen',
  llama: 'Llama',
  deepseek: 'DeepSeek',
  gemma: 'Gemma',
  mistral: 'Mistral',
  phi: 'Phi',
  claude: 'Claude',
  openai: 'OpenAI',
  relic: 'Otros',
};

function formatCompactName(name: string): string {
  return name
    .replace(/\bHuihui\s+Ai\s+Huihui\s+/gi, '')
    .replace(/\bQwen\s+Qwen/gi, 'Qwen')
    .replace(/\s*Instruct\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  activeModel,
  activeDraftModelId = null,
  isSwitching = false,
  onSelectModel,
  onOpenModelsHub,
  dropdownDirection = 'up',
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
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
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

  const compatibleDrafts = activeModel
    ? models.filter((m) => m.id !== activeModel.id && m.vocabSize === activeModel.vocabSize && m.hiddenDim < activeModel.hiddenDim)
    : [];

  const shortLabel = activeModel ? formatCompactName(activeModel.displayName).slice(0, 22) : 'Sin modelo';

  return (
    <div className="relative font-sans select-none min-w-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        disabled={isSwitching}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title="Cambiar modelo activo"
        className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-full bg-surface hover:bg-surface-elevated border border-white/10 hover:border-white/20 text-gray-100 text-xs font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.98] max-w-[180px] sm:max-w-[240px] min-w-0"
      >
        {isSwitching ? (
          <Loader2 className="w-4 h-4 text-danger animate-spin shrink-0" />
        ) : activeModel ? (
          <ModelFamilyLogo
            modelIdOrName={activeModel.displayName || activeModel.id}
            size={22}
            className="!rounded-full !p-0.5"
          />
        ) : (
          <Cpu className="w-4 h-4 text-danger shrink-0" />
        )}
        <span className="truncate font-medium tracking-tight">{shortLabel}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-150 shrink-0 ${isOpen ? 'rotate-180 text-white' : ''}`} />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Modelos disponibles"
          className={`absolute right-0 w-68 sm:w-72 max-w-[calc(100vw-1.5rem)] bg-surface border border-white/10 rounded-2xl p-1.5 z-50 shadow-2xl shadow-black/80 animate-m3-enter ${
            dropdownDirection === 'down' ? 'top-full mt-2' : 'bottom-full mb-2'
          }`}
        >
          {families.length > 1 && (
            <div className="flex items-center gap-1 px-1 pb-1.5 mb-1 border-b border-white/10 overflow-x-auto">
              {families.map((fam) => (
                <button
                  key={fam}
                  type="button"
                  onClick={() => setSelectedFamily(fam)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                    fam === currentFamily
                      ? 'bg-accent-muted text-white'
                      : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                  }`}
                >
                  {FAMILY_LABELS[fam]}
                </button>
              ))}
            </div>
          )}

          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {visibleModels.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-gray-400">
                Sin modelos en <code className="font-mono text-gray-300">models/</code>
              </div>
            ) : (
              visibleModels.map((m) => {
                const isSelected = activeModel?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setIsOpen(false);
                      if (!isSelected) onSelectModel(m.id, null);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-xl transition-colors cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? 'bg-accent-muted/18 border border-accent/50 text-white'
                        : 'hover:bg-surface-elevated border border-transparent text-gray-200'
                    }`}
                  >
                    <ModelFamilyLogo modelIdOrName={m.displayName || m.id} size={22} className="!rounded-lg !p-0.5" />
                    <span className="text-xs font-medium truncate flex-1">{formatCompactName(m.displayName)}</span>
                    <span className="text-[10px] font-mono text-gray-400 shrink-0">{(m.sizeMB / 1024).toFixed(1)}G</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-danger shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {activeModel && compatibleDrafts.length > 0 && (
            <div className="border-t border-white/10 pt-1.5 mt-1">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onSelectModel(activeModel.id, activeDraftModelId ? null : compatibleDrafts[0].id);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  activeDraftModelId ? 'bg-accent-muted/15 text-danger-soft' : 'text-gray-400 hover:bg-surface-elevated hover:text-gray-200'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Zap className="w-3 h-3 text-danger shrink-0" />
                  <span className="truncate">Draft rápido ({formatCompactName(compatibleDrafts[0].displayName)})</span>
                </span>
                {activeDraftModelId && <Check className="w-3 h-3 text-danger shrink-0" />}
              </button>
            </div>
          )}

          <div className="border-t border-white/10 pt-1.5 mt-1">
            <button
              type="button"
              onClick={() => { setIsOpen(false); onOpenModelsHub(); }}
              className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-danger-soft hover:bg-accent-muted/15 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Administrar modelos</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ModelSelector;
