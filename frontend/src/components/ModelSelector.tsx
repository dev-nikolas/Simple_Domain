/**
 * Simple Domain — Selector de Modelos Estilo Gemini (Integrado en CommandInput)
 * Muestra el modelo .relic activo, categorías de uso, draft especulativo opcional y acceso a /models.
 */

import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Check, Cpu, Plus, Loader2, Zap } from 'lucide-react';
import { InstalledRelicModel } from '../types/models';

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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [isOpen]);

  // Modelos draft compatibles: menor dimensión oculta e idéntico vocabSize que el modelo activo
  const compatibleDrafts = activeModel
    ? models.filter(
        (m) =>
          m.id !== activeModel.id &&
          m.vocabSize === activeModel.vocabSize &&
          m.hiddenDim < activeModel.hiddenDim
      )
    : [];

  const shortLabel = activeModel
    ? activeModel.displayName.replace(/\s*Instruct\s*/i, '').slice(0, 20)
    : 'Sin modelo';

  return (
    <div className="relative font-sans select-none" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        disabled={isSwitching}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title="Cambiar modelo .relic activo"
        className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-[#141622] hover:bg-[#1a1e2e] border border-[#262a3d] hover:border-cyber-red text-gray-200 text-xs font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyber-red active:scale-95 max-w-[140px] xs:max-w-[170px] sm:max-w-[220px]"
      >
        {isSwitching ? (
          <Loader2 className="w-3.5 h-3.5 text-cyber-red animate-spin shrink-0" />
        ) : (
          <Cpu className="w-3.5 h-3.5 text-cyber-red shrink-0" />
        )}
        <span className="truncate max-w-[85px] xs:max-w-[110px] sm:max-w-[150px] font-semibold tracking-tight">
          {shortLabel}
        </span>
        {activeDraftModelId && (
          <span className="hidden sm:inline-flex items-center px-1 py-0.5 rounded bg-cyber-red/20 text-cyber-red text-[9px] font-mono font-bold">
            +DRAFT
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-150 shrink-0 ${
            isOpen ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Modelos RELIC disponibles"
          className="absolute bottom-full right-0 mb-2.5 w-72 sm:w-80 max-w-[calc(100vw-2rem)] bg-[#0d0f17] border border-[#2b3044] rounded-2xl p-2 z-50 shadow-[0_20px_50px_rgba(0,0,0,0.92)] motion-reduce:transition-none"
        >
          <div className="px-3 py-1.5 border-b border-[#1f2333] flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-gray-400 font-bold">
              Modelo RELIC
            </span>
            <span className="text-[10px] font-mono text-cyber-red font-semibold">
              {models.length} .relic
            </span>
          </div>

          <div className="py-1.5 max-h-64 overflow-y-auto space-y-1">
            {models.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-gray-400">
                No se detectaron archivos <code className="text-cyber-red">.relic</code> en{' '}
                <code>models/</code>.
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
                      if (!isSelected) {
                        onSelectModel(m.id, null);
                      }
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl transition-colors cursor-pointer flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red ${
                      isSelected
                        ? 'bg-cyber-red/15 border border-cyber-red/50 text-white'
                        : 'hover:bg-white/5 border border-transparent text-gray-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-gray-100 truncate">
                        {m.geminiTier}
                      </div>
                      <div className="text-[11px] font-mono text-gray-400 truncate mt-0.5">
                        {m.displayName} · {m.quantLabel.replace('_FP16_4X4', '')} ·{' '}
                        {(m.sizeMB / 1024).toFixed(2)} GB
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-cyber-red shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {activeModel && compatibleDrafts.length > 0 && (
            <div className="border-t border-[#1f2333] pt-1.5 pb-1 px-2">
              <div className="px-1 pb-1 text-[10px] font-mono uppercase tracking-wider text-gray-400 flex items-center gap-1">
                <Zap className="w-3 h-3 text-cyber-red" />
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
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-mono flex items-center justify-between transition-colors cursor-pointer ${
                      draftOn
                        ? 'bg-cyber-red/20 text-white border border-cyber-red/40'
                        : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
                    }`}
                  >
                    <span className="truncate">Acelerar con {d.displayName}</span>
                    {draftOn && <Check className="w-3.5 h-3.5 text-cyber-red shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="border-t border-[#1f2333] pt-1.5 mt-1">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenModelsHub();
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-mono font-bold text-cyber-red hover:bg-cyber-red/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red"
            >
              <span className="flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                <span>Descargar / Convertir modelos</span>
              </span>
              <span className="text-[10px] text-gray-400">/models</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ModelSelector;
