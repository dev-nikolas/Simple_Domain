/**
 * Simple Domain — Selector de Modelos Estilo Gemini (Integrado en CommandInput)
 * Muestra el modelo .relic activo con logotipo de familia, draft especulativo opcional y acceso a /models.
 */

import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Check, Cpu, Plus, Loader2, Zap } from 'lucide-react';
import { InstalledRelicModel } from '../../types/models';
import { ModelFamilyLogo } from '../models/ModelFamilyLogo';

interface ModelSelectorProps {
  models: InstalledRelicModel[];
  activeModel: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  isSwitching?: boolean;
  onSelectModel: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub: () => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  activeModel,
  activeDraftModelId = null,
  isSwitching = false,
  onSelectModel,
  onOpenModelsHub,
}) => {
  const [isOpen, setIsOpen] = useState(false);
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

  const compatibleDrafts = activeModel
    ? models.filter((m) => m.id !== activeModel.id && m.vocabSize === activeModel.vocabSize && m.hiddenDim < activeModel.hiddenDim)
    : [];

  const shortLabel = activeModel ? activeModel.displayName.replace(/\s*Instruct\s*/i, '').slice(0, 20) : 'Sin modelo';

  return (
    <div className="relative font-sans select-none min-w-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        disabled={isSwitching}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title="Cambiar modelo activo"
        className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-full bg-[#14161c] hover:bg-[#1a1d24] border border-white/10 hover:border-white/20 text-gray-100 text-xs font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b83244] active:scale-[0.98] max-w-[180px] sm:max-w-[240px] min-w-0"
      >
        {isSwitching ? (
          <Loader2 className="w-4 h-4 text-[#e06c7a] animate-spin shrink-0" />
        ) : activeModel ? (
          <ModelFamilyLogo
            modelIdOrName={activeModel.displayName || activeModel.id}
            size={24}
            className="!rounded-full !p-0.5"
          />
        ) : (
          <Cpu className="w-4 h-4 text-[#e06c7a] shrink-0" />
        )}
        <span className="truncate font-medium tracking-tight">{shortLabel}</span>
        {activeDraftModelId && (
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#9e2a3b]/20 text-[#f08c98] text-[10px] font-medium shrink-0">
            +Draft
          </span>
        )}
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-150 shrink-0 ${isOpen ? 'rotate-180 text-white' : ''}`} />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Modelos disponibles"
          className="absolute bottom-full right-0 mb-2.5 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] bg-[#14161c] border border-white/10 rounded-2xl p-2 z-50 shadow-2xl shadow-black/80 motion-reduce:transition-none"
        >
          <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-200">Modelo</span>
            <span className="px-2 py-0.5 rounded-full bg-[#9e2a3b]/15 text-[11px] text-[#f08c98] font-medium">
              {models.length} disponibles
            </span>
          </div>

          <div className="py-1.5 max-h-64 overflow-y-auto space-y-1">
            {models.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-gray-400">
                No se detectaron archivos <code className="font-mono text-[#f08c98]">.relic</code> en{' '}
                <code className="font-mono text-gray-300">models/</code>.
              </div>
            ) : (
              models.map((m) => {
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
                    className={`w-full text-left px-3 py-2.5 min-h-[44px] rounded-xl transition-colors cursor-pointer flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b83244] ${
                      isSelected
                        ? 'bg-[#9e2a3b]/15 border border-[#b83244]/50 text-white'
                        : 'hover:bg-[#1a1d24] border border-transparent text-gray-200'
                    }`}
                  >
                    <ModelFamilyLogo
                      modelIdOrName={m.displayName || m.id}
                      size={24}
                      className="!rounded-lg !p-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-gray-100 truncate">{m.geminiTier}</div>
                      <div className="text-[11px] text-gray-400 truncate mt-0.5">
                        {m.displayName} · <span className="font-mono">{m.quantLabel.replace('_FP16_4X4', '')}</span> · {(m.sizeMB / 1024).toFixed(2)} GB
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#e06c7a] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {activeModel && compatibleDrafts.length > 0 && (
            <div className="border-t border-white/10 pt-2 pb-1 px-1.5 space-y-1">
              <div className="px-1.5 pb-1 text-[11px] font-medium text-gray-400 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#e06c7a] shrink-0" />
                <span>Speculative Draft (KL = 0.0)</span>
              </div>
              {compatibleDrafts.map((d) => {
                const draftOn = activeDraftModelId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onSelectModel(activeModel.id, draftOn ? null : d.id);
                    }}
                    className={`w-full text-left px-2.5 py-2 min-h-[44px] sm:min-h-[36px] rounded-xl text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                      draftOn
                        ? 'bg-[#9e2a3b]/20 text-white border border-[#b83244]/45'
                        : 'text-gray-300 hover:bg-[#1a1d24] hover:text-white border border-transparent'
                    }`}
                  >
                    <ModelFamilyLogo
                      modelIdOrName={d.displayName || d.id}
                      size={24}
                      className="!rounded-lg !p-0.5"
                    />
                    <span className="truncate flex-1">Acelerar con {d.displayName}</span>
                    {draftOn && <Check className="w-3.5 h-3.5 text-[#e06c7a] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="border-t border-white/10 pt-2 mt-1">
            <button
              type="button"
              onClick={() => { setIsOpen(false); onOpenModelsHub(); }}
              className="w-full flex items-center justify-between px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-full text-xs font-medium text-[#f08c98] hover:bg-[#9e2a3b]/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b83244]"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Descargar / Convertir modelos</span>
              </span>
              <span className="text-[11px] font-mono text-gray-400 shrink-0">/models</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ModelSelector;
