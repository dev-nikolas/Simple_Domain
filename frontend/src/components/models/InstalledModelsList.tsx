/**
 * Simple Domain — Biblioteca Organizada de Modelos .relic Instalados en models/
 */

import React, { useState } from 'react';
import { CheckCircle2, HardDrive, Layers, Play, Settings, Save } from 'lucide-react';
import { InstalledRelicModel, ModelSettings } from '../../types/models';
import { fetchCartridges, fetchModelSettings, updateModelSettings } from '../../services/modelsApi';

interface InstalledModelsListProps {
  models: InstalledRelicModel[];
  activeModelId: string | null;
  activeDraftModelId: string | null;
  isSwitching: boolean;
  onActivate: (modelId: string) => void;
}

export const InstalledModelsList: React.FC<InstalledModelsListProps> = ({
  models,
  activeModelId,
  activeDraftModelId,
  isSwitching,
  onActivate,
}) => {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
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
                    <span>
                      heads={m.numHeads}/{m.numKvHeads}
                    </span>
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
                    className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                      openSlug === m.slug
                        ? 'bg-cyber-red/20 border-cyber-red text-white'
                        : 'bg-[#121521] hover:bg-[#1a1e2e] border-[#2d334a] text-gray-300 hover:text-white'
                    }`}
                    title="Configurar rol y parámetros de este modelo"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                  {isActive ? (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyber-red text-white text-xs font-mono font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Modelo Activo</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isSwitching}
                      onClick={() => onActivate(m.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161926] hover:bg-cyber-red border border-[#2d334a] hover:border-cyber-red disabled:opacity-50 text-gray-100 hover:text-white text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Usar este modelo</span>
                    </button>
                  )}
                </div>
              </div>
              {openSlug === m.slug && draftSettings && (
                <div className="mt-2 p-3.5 rounded-xl bg-[#0e111b] border border-[#2b3148] space-y-3 text-xs font-mono">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-gray-400">
                      Rol / System Prompt (vacío = asistente técnico neutral)
                    </label>
                    <textarea
                      rows={2}
                      value={draftSettings.systemPrompt}
                      onChange={(e) => setDraftSettings({ ...draftSettings, systemPrompt: e.target.value })}
                      placeholder="Ej: Eres un asistente técnico claro y directo..."
                      className="w-full bg-[#070910] border border-[#262c42] rounded-lg p-2 text-xs text-gray-200 focus:outline-none focus:border-cyber-red"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 text-gray-300">
                      <span>Temp:</span>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="2"
                        value={draftSettings.temperature}
                        onChange={(e) => setDraftSettings({ ...draftSettings, temperature: Number(e.target.value) })}
                        className="w-16 bg-[#070910] border border-[#262c42] rounded px-1.5 py-1 text-gray-200"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-gray-300">
                      <span>Max Tokens:</span>
                      <input
                        type="number"
                        step="64"
                        min="64"
                        max="4096"
                        value={draftSettings.maxTokens}
                        onChange={(e) => setDraftSettings({ ...draftSettings, maxTokens: Number(e.target.value) })}
                        className="w-20 bg-[#070910] border border-[#262c42] rounded px-1.5 py-1 text-gray-200"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftSettings.enableRelicAgent}
                        onChange={(e) => setDraftSettings({ ...draftSettings, enableRelicAgent: e.target.checked })}
                        className="accent-red-600"
                      />
                      <span>Activar identidad de agente RELIC</span>
                    </label>
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={handleSaveSettings}
                      className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white font-bold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingSettings ? 'Guardando...' : 'Guardar'}</span>
                    </button>
                  </div>
                  {availableCartridges.length > 0 && (
                    <div className="pt-2 border-t border-[#1e2336] space-y-1.5">
                      <span className="block text-[11px] text-gray-400">Cartuchos de Tema montados (presupuesto global Top-K):</span>
                      <div className="flex flex-wrap gap-3">
                        {availableCartridges.map((c) => {
                          const mounted = (draftSettings.cartridges || []).includes(c.id);
                          return (
                            <label key={c.id} className="inline-flex items-center gap-1.5 text-gray-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={mounted}
                                onChange={(e) => {
                                  const prev = draftSettings.cartridges || [];
                                  const next = e.target.checked
                                    ? Array.from(new Set([...prev, c.id]))
                                    : prev.filter((id) => id !== c.id);
                                  setDraftSettings({ ...draftSettings, cartridges: next });
                                }}
                                className="accent-red-600"
                              />
                              <span>{c.name} ({c.chunkCount} fragmentos)</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default InstalledModelsList;
