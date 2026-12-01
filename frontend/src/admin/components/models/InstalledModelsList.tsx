/**
 * Simple Domain — Biblioteca Organizada de Modelos de IA Instalados
 * Configuración general compartida + menú desplegable por modelo para personalización y acciones.
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Circle,
  Flame,
  HardDrive,
  Play,
  RotateCcw,
  Settings,
  Sliders,
  Trash2,
} from 'lucide-react';
import { InstalledRelicModel, ModelSettings } from '../../../types/models';
import { fetchCartridges, fetchModelSettings, updateModelSettings } from '../../../services/modelsApi';
import { ModelSettingsEditor } from './ModelSettingsEditor';
import { GlobalModelsSettingsCard } from './GlobalModelsSettingsCard';

interface InstalledModelsListProps {
  models: InstalledRelicModel[];
  activeModelId: string | null;
  activeDraftModelId: string | null;
  isSwitching: boolean;
  onActivate: (modelId: string) => void;
  onDeleteModel?: (modelId: string) => void;
  onWarmup?: () => void;
  isWarmingUp?: boolean;
  autoOpenGlobalConfig?: boolean;
}

export const InstalledModelsList: React.FC<InstalledModelsListProps> = ({
  models,
  activeModelId,
  activeDraftModelId,
  isSwitching,
  onActivate,
  onDeleteModel,
  onWarmup,
  isWarmingUp = false,
  autoOpenGlobalConfig = false,
}) => {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [menuSlug, setMenuSlug] = useState<string | null>(null);
  const [modelToDelete, setModelToDelete] = useState<InstalledRelicModel | null>(null);
  const [draftSettings, setDraftSettings] = useState<ModelSettings | null>(null);
  const [availableCartridges, setAvailableCartridges] = useState<Array<{ id: string; name: string; chunkCount: number }>>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (!menuSlug) return;
    const close = () => setMenuSlug(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuSlug]);

  const openCustomEditor = async (slug: string) => {
    setMenuSlug(null);
    if (openSlug === slug) {
      setOpenSlug(null);
      setDraftSettings(null);
      return;
    }
    setOpenSlug(slug);
    fetchCartridges().then(setAvailableCartridges).catch(() => setAvailableCartridges([]));
    try {
      const s = await fetchModelSettings(slug);
      setDraftSettings({ ...s, useCustomSettings: true });
    } catch {
      setDraftSettings({
        slug,
        systemPrompt: '',
        enableRelicAgent: false,
        temperature: 0.3,
        maxTokens: 512,
        autoWarmup: false,
        useCustomSettings: true,
        cartridges: [],
        allowedPaths: [],
      });
    }
  };

  const resetToGlobal = async (slug: string) => {
    setMenuSlug(null);
    try {
      await updateModelSettings(slug, { useCustomSettings: false });
      if (openSlug === slug) {
        setOpenSlug(null);
        setDraftSettings(null);
      }
    } catch {
      // Ignora si falla red
    }
  };

  const handleAutoSavePaths = async (nextPaths: string[]) => {
    if (!draftSettings) return;
    const next = { ...draftSettings, allowedPaths: nextPaths, useCustomSettings: true };
    setDraftSettings(next);
    try {
      const saved = await updateModelSettings(draftSettings.slug, { allowedPaths: nextPaths, useCustomSettings: true });
      setDraftSettings(saved);
    } catch {
      // Mantiene estado local si falla red
    }
  };

  const handleSaveSettings = async () => {
    if (!draftSettings) return;
    setSavingSettings(true);
    try {
      const saved = await updateModelSettings(draftSettings.slug, { ...draftSettings, useCustomSettings: true });
      setDraftSettings(saved);
      setOpenSlug(null);
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <section aria-labelledby="installed-models-heading" className="space-y-4">
      <GlobalModelsSettingsCard autoOpen={autoOpenGlobalConfig} />

      <div className="flex items-center justify-between pt-1">
        <div>
          <h2
            id="installed-models-heading"
            className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2"
          >
            <HardDrive className="w-4 h-4 text-cyber-red" />
            <span>Modelos de IA Instalados ({models.length})</span>
          </h2>
          <p className="text-xs text-gray-400 font-sans">
            Heredan la configuración general; usa el menú de cada modelo si deseas personalizarlo por separado.
          </p>
        </div>
      </div>

      {models.length === 0 ? (
        <div className="border border-dashed border-[#262b3f] rounded-xl p-8 text-center text-xs text-gray-400 font-sans">
          No hay modelos instalados todavía. Descarga uno desde la pestaña Recomendados.
        </div>
      ) : (
        <div className="space-y-2.5">
          {models.map((m) => {
            const isActive = m.id === activeModelId;
            const isDraft = m.id === activeDraftModelId;
            const isMenuOpen = menuSlug === m.slug;

            return (
              <div key={m.id}>
                <div
                  className={`rounded-xl p-3.5 sm:p-4 border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isActive
                      ? 'bg-emerald-950/15 border-emerald-500/40'
                      : 'bg-[#0b0d14] border-[#232736] hover:border-[#343a54]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-sans font-semibold text-white">{m.displayName}</span>
                      <span className="text-[11px] font-mono text-gray-400">
                        {(m.sizeMB / 1024).toFixed(2)} GB
                      </span>
                      {isActive ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/45 text-emerald-300 text-[10px] font-mono font-bold flex items-center gap-1">
                          <Circle className="w-2 h-2 fill-emerald-400 text-emerald-400" />
                          ACTIVO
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
                    </div>

                    <div className="text-[11px] font-mono text-gray-500 truncate select-text">
                      {m.relativePath}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setMenuSlug(isMenuOpen ? null : m.slug)}
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-sans transition-colors cursor-pointer ${
                          isMenuOpen || openSlug === m.slug
                            ? 'bg-[#1a1e2e] border-cyber-red text-white'
                            : 'bg-[#121521] hover:bg-[#1a1e2e] border-[#2d334a] text-gray-300 hover:text-white'
                        }`}
                        title="Opciones de este modelo"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        <ChevronDown className={`w-3 h-3 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 mt-1.5 w-60 rounded-xl bg-[#0e1018] border border-[#2a3046] shadow-2xl shadow-black/80 py-1.5 z-40 font-sans text-xs"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => openCustomEditor(m.slug)}
                            className="w-full px-3 py-2 text-left text-gray-200 hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                          >
                            <Sliders className="w-3.5 h-3.5 text-cyber-red shrink-0" />
                            <span>{openSlug === m.slug ? 'Cerrar personalización' : 'Personalizar este modelo'}</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => resetToGlobal(m.slug)}
                            className="w-full px-3 py-2 text-left text-gray-300 hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            <span>Usar configuración global</span>
                          </button>
                          {isActive && onWarmup && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={isWarmingUp}
                              onClick={() => {
                                setMenuSlug(null);
                                onWarmup();
                              }}
                              className="w-full px-3 py-2 text-left text-emerald-300 hover:bg-white/5 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              <Flame className="w-3.5 h-3.5 shrink-0" />
                              <span>{isWarmingUp ? 'Calentando…' : 'Recalentar en memoria'}</span>
                            </button>
                          )}
                          {!isActive && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={isSwitching}
                              onClick={() => {
                                setMenuSlug(null);
                                onActivate(m.id);
                              }}
                              className="w-full px-3 py-2 text-left text-gray-200 hover:bg-white/5 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span>Activar en chat</span>
                            </button>
                          )}
                          {!isActive && onDeleteModel && (
                            <div className="my-1 border-t border-[#1f2436]">
                              <button
                                type="button"
                                role="menuitem"
                                disabled={isSwitching}
                                onClick={() => {
                                  setMenuSlug(null);
                                  setModelToDelete(m);
                                }}
                                className="w-full px-3 py-2 text-left text-red-400 hover:bg-red-950/40 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Eliminar modelo</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {isActive ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-950/50 border border-emerald-500/45 text-emerald-300 text-xs font-mono font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>ACTIVO · EN MEMORIA</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isSwitching}
                        onClick={() => onActivate(m.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161926] hover:bg-cyber-red border border-[#2d334a] hover:border-cyber-red disabled:opacity-50 text-gray-100 hover:text-white text-xs font-mono font-bold transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Activar</span>
                      </button>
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
                    onAutoSavePaths={handleAutoSavePaths}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {modelToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#10131d] border border-red-500/50 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl font-sans">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-500/40">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Eliminar modelo</h3>
                <p className="text-xs text-gray-400">Esta acción no se puede deshacer.</p>
              </div>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed">
              ¿Deseas eliminar permanentemente{' '}
              <code className="text-white font-mono bg-white/10 px-1.5 py-0.5 rounded">{modelToDelete.relativePath}</code>{' '}
              ({(modelToDelete.sizeMB / 1024).toFixed(2)} GB)?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModelToDelete(null)}
                className="px-4 py-2 rounded-lg bg-[#1a1e2e] hover:bg-[#252b40] text-gray-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onDeleteModel && modelToDelete) onDeleteModel(modelToDelete.id);
                  setModelToDelete(null);
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirmar eliminación</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default InstalledModelsList;
