/**
 * Simple Domain — Biblioteca Organizada de Modelos .relic Instalados en models/
 */

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Circle, HardDrive, Layers, Play, Settings, Trash2 } from 'lucide-react';
import { InstalledRelicModel, ModelSettings } from '../../../types/models';
import { fetchCartridges, fetchModelSettings, updateModelSettings } from '../../../services/modelsApi';
import { ModelSettingsEditor } from './ModelSettingsEditor';

interface InstalledModelsListProps {
  models: InstalledRelicModel[];
  activeModelId: string | null;
  activeDraftModelId: string | null;
  isSwitching: boolean;
  onActivate: (modelId: string) => void;
  onDeleteModel?: (modelId: string) => void;
}

export const InstalledModelsList: React.FC<InstalledModelsListProps> = ({
  models,
  activeModelId,
  activeDraftModelId,
  isSwitching,
  onActivate,
  onDeleteModel,
}) => {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [modelToDelete, setModelToDelete] = useState<InstalledRelicModel | null>(null);
  const [draftSettings, setDraftSettings] = useState<ModelSettings | null>(null);
  const [availableCartridges, setAvailableCartridges] = useState<Array<{ id: string; name: string; chunkCount: number }>>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  const toggleSettings = async (slug: string) => {
    if (openSlug === slug) {
      setOpenSlug(null);
      setDraftSettings(null);
      return;
    }
    setOpenSlug(slug);
    fetchCartridges().then(setAvailableCartridges).catch(() => setAvailableCartridges([]));
    try {
      const s = await fetchModelSettings(slug);
      setDraftSettings(s);
    } catch {
      setDraftSettings({
        slug,
        systemPrompt: '',
        enableRelicAgent: false,
        temperature: 0.3,
        maxTokens: 512,
        autoWarmup: false,
        cartridges: [],
        allowedPaths: [],
      });
    }
  };

  const handleSaveSettings = async () => {
    if (!draftSettings) return;
    setSavingSettings(true);
    try {
      const saved = await updateModelSettings(draftSettings.slug, draftSettings);
      setDraftSettings(saved);
      setOpenSlug(null);
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <section aria-labelledby="installed-models-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2
            id="installed-models-heading"
            className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2"
          >
            <HardDrive className="w-4 h-4 text-cyber-red" />
            <span>Modelos .relic Detectados en models/ ({models.length})</span>
          </h2>
          <p className="text-xs text-gray-400">
            Inspección binaria en vivo de cabeceras de 64 bytes (<code>RelicFileHeader</code>).
          </p>
        </div>
      </div>

      {models.length === 0 ? (
        <div className="border border-dashed border-[#262b3f] rounded-xl p-8 text-center text-xs text-gray-400">
          No se encontraron modelos <code>.relic</code> en la carpeta <code>models/</code>. Descarga y convierte uno desde el panel superior.
        </div>
      ) : (
        <div className="space-y-2.5">
          {models.map((m) => {
            const isActive = m.id === activeModelId;
            const isDraft = m.id === activeDraftModelId;

            return (
              <div key={m.id}>
                <div
                  className={`rounded-xl p-3.5 sm:p-4 border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isActive
                      ? 'bg-cyber-red/10 border-cyber-red/60'
                      : 'bg-[#0b0d14] border-[#232738] hover:border-[#343a54]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">{m.displayName}</span>
                      <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] font-mono text-gray-300">
                        {m.quantLabel}
                        {m.fwhtRotated ? ' + FWHT' : ''}
                      </span>
                      <span className="text-[11px] font-mono text-gray-400">
                        v{m.version} · {(m.sizeMB / 1024).toFixed(2)} GB
                      </span>
                      {isActive ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-[10px] font-mono font-bold flex items-center gap-1">
                          <Circle className="w-2 h-2 fill-emerald-400 text-emerald-400 animate-pulse" />
                          ACTIVO
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-gray-400 text-[10px] font-mono">
                          INACTIVO
                        </span>
                      )}
                      {isDraft && (
                        <span className="px-2 py-0.5 rounded bg-cyber-red/20 text-cyber-red text-[10px] font-mono font-bold">
                          DRAFT ACTIVO
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] font-mono text-gray-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-gray-300 select-text">{m.relativePath}</span>
                      <span>d_model={m.hiddenDim}</span>
                      <span>capas={m.numLayers}</span>
                      <span>heads={m.numHeads}/{m.numKvHeads}</span>
                      <span>vocab={m.vocabSize}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-gray-400">
                      <Layers className="w-3 h-3 text-cyber-red" />
                      <span>
                        {m.loraCompatible1536
                          ? 'Compatible con Cartuchos LoRA 1536d + KB BM25'
                          : 'Modo Base Puro + KB BM25 (Cartuchos LoRA 1536d omitidos automáticamente)'}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSettings(m.slug)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                        openSlug === m.slug
                          ? 'bg-cyber-red/20 border-cyber-red text-white'
                          : 'bg-[#121521] hover:bg-[#1a1e2e] border-[#2d334a] text-gray-300 hover:text-white'
                      }`}
                      title="Configurar rol, carpetas y parámetros de este modelo"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Configurar</span>
                    </button>
                    {isActive ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyber-red/20 border border-cyber-red text-cyber-red text-xs font-mono font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>ACTIVO · EN MEMORIA</span>
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isSwitching}
                          onClick={() => onActivate(m.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161926] hover:bg-cyber-red border border-[#2d334a] hover:border-cyber-red disabled:opacity-50 text-gray-100 hover:text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Activar</span>
                        </button>
                        {onDeleteModel && (
                          <button
                            type="button"
                            disabled={isSwitching}
                            onClick={() => setModelToDelete(m)}
                            className="p-2 rounded-lg bg-[#161926] hover:bg-red-950/80 border border-[#2d334a] hover:border-red-600/70 text-gray-400 hover:text-red-300 transition-colors cursor-pointer"
                            title="Eliminar este archivo de modelo .relic"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
                {openSlug === m.slug && draftSettings && (
                  <ModelSettingsEditor
                    draftSettings={draftSettings}
                    setDraftSettings={setDraftSettings}
                    availableCartridges={availableCartridges}
                    savingSettings={savingSettings}
                    onSave={handleSaveSettings}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {modelToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#10131d] border border-cyber-red/50 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-cyber-red">
              <div className="p-2.5 rounded-xl bg-red-950/60 border border-cyber-red/40">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-tech text-base font-bold text-white uppercase tracking-wider">Eliminar Modelo</h3>
                <p className="text-xs text-gray-400">Esta acción no se puede deshacer.</p>
              </div>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed">
              ¿Estás seguro de que deseas eliminar permanentemente el archivo <code className="text-white font-mono bg-white/10 px-1.5 py-0.5 rounded">{modelToDelete.relativePath}</code> ({(modelToDelete.sizeMB / 1024).toFixed(2)} GB)?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModelToDelete(null)}
                className="px-4 py-2 rounded-lg bg-[#1a1e2e] hover:bg-[#252b40] text-gray-300 hover:text-white text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onDeleteModel && modelToDelete) {
                    onDeleteModel(modelToDelete.id);
                  }
                  setModelToDelete(null);
                }}
                className="px-4 py-2 rounded-lg bg-cyber-red hover:bg-red-700 text-white text-xs font-mono font-bold transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirmar Eliminación</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default InstalledModelsList;
