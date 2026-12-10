/**
 * Simple Domain — Biblioteca Organizada de Modelos de IA Instalados
 * Configuración general compartida + menú desplegable por modelo para personalización y acciones.
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, HardDrive, Trash2 } from 'lucide-react';
import { InstalledRelicModel, ModelSettings } from '../../../types/models';
import { fetchCartridges, fetchModelSettings, updateModelSettings } from '../../../services/modelsApi';
import { GlobalModelsSettingsCard } from './GlobalModelsSettingsCard';
import { InstalledModelCard } from './InstalledModelCard';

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
  enabledModels?: string[];
  globalRecommended?: string[];
  onTogglePublishModel?: (modelId: string) => void;
  onToggleRecommendModel?: (modelId: string) => void;
  togglingPublishModelId?: string | null;
  togglingRecommendModelId?: string | null;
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
  enabledModels = [],
  globalRecommended = [],
  onTogglePublishModel,
  onToggleRecommendModel,
  togglingPublishModelId = null,
  togglingRecommendModelId = null,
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
    setDraftSettings({ ...draftSettings, allowedPaths: nextPaths, useCustomSettings: true });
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
          <h2 id="installed-models-heading" className="text-base sm:text-lg font-semibold text-white tracking-tight flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-accent-soft" />
            <span>Modelos de IA Instalados <span className="font-mono text-gray-400">({models.length})</span></span>
          </h2>
          <p className="text-xs text-gray-400 font-sans mt-0.5">
            Heredan la configuración general; usa el menú de cada modelo si deseas personalizarlo por separado.
          </p>
        </div>
      </div>

      {models.length === 0 ? (
        <div className="border border-dashed border-white/15 rounded-2xl p-8 text-center text-xs text-gray-400 font-sans bg-surface/50">
          No hay modelos instalados todavía. Descarga uno desde la pestaña Recomendados.
        </div>
      ) : (
        <div className="space-y-2.5">
          {models.map((m) => (
            <InstalledModelCard
              key={m.id}
              model={m}
              isActive={m.id === activeModelId}
              isDraft={m.id === activeDraftModelId}
              isMenuOpen={menuSlug === m.slug}
              isEditorOpen={openSlug === m.slug}
              isPublished={enabledModels.includes(m.id)}
              isRecommended={globalRecommended.includes(m.id)}
              isTogglingPublish={togglingPublishModelId === m.id}
              isTogglingRecommend={togglingRecommendModelId === m.id}
              isSwitching={isSwitching}
              isWarmingUp={isWarmingUp}
              hasPublishToggle={Boolean(onTogglePublishModel)}
              hasRecommendToggle={Boolean(onToggleRecommendModel)}
              hasWarmup={Boolean(onWarmup)}
              hasDelete={Boolean(onDeleteModel)}
              draftSettings={draftSettings}
              setDraftSettings={setDraftSettings}
              availableCartridges={availableCartridges}
              savingSettings={savingSettings}
              onToggleMenu={() => setMenuSlug(menuSlug === m.slug ? null : m.slug)}
              onCloseMenu={() => setMenuSlug(null)}
              onOpenCustomEditor={() => void openCustomEditor(m.slug)}
              onResetToGlobal={() => void resetToGlobal(m.slug)}
              onWarmup={onWarmup}
              onActivate={() => onActivate(m.id)}
              onRequestDelete={() => setModelToDelete(m)}
              onTogglePublish={onTogglePublishModel ? () => onTogglePublishModel(m.id) : undefined}
              onToggleRecommend={onToggleRecommendModel ? () => onToggleRecommendModel(m.id) : undefined}
              onSaveSettings={() => void handleSaveSettings()}
              onAutoSavePaths={handleAutoSavePaths}
            />
          ))}
        </div>
      )}

      {modelToDelete && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-white/10 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl font-sans">
            <div className="flex items-center gap-3 text-accent-soft">
              <div className="p-2.5 rounded-xl bg-accent-muted/15 border border-accent/30">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">Eliminar modelo</h3>
                <p className="text-xs text-gray-400">Esta acción no se puede deshacer.</p>
              </div>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed">
              ¿Deseas eliminar permanentemente{' '}
              <code className="text-white font-mono bg-white/10 px-1.5 py-0.5 rounded">{modelToDelete.relativePath}</code>{' '}
              (<span className="font-mono">{(modelToDelete.sizeMB / 1024).toFixed(2)} GB</span>)?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModelToDelete(null)}
                className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white text-xs font-medium transition-all duration-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onDeleteModel && modelToDelete) onDeleteModel(modelToDelete.id);
                  setModelToDelete(null);
                }}
                className="px-4 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5"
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
