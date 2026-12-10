/**
 * Simple Domain — Biblioteca Organizada de Modelos de IA Instalados
 * Configuración general compartida + menú desplegable por modelo para personalización y acciones.
 */

import React, { useState } from 'react';
import { HardDrive } from 'lucide-react';
import { InstalledRelicModel } from '../../../types/models';
import { GlobalModelsSettingsCard } from './GlobalModelsSettingsCard';
import { InstalledModelCard } from './InstalledModelCard';
import { InstalledModelDeleteModal } from './InstalledModelDeleteModal';
import { useModelSettingsEditor } from '../../../hooks/useModelSettingsEditor';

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
  const [modelToDelete, setModelToDelete] = useState<InstalledRelicModel | null>(null);
  const editor = useModelSettingsEditor();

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
              isMenuOpen={editor.menuSlug === m.slug}
              isEditorOpen={editor.openSlug === m.slug}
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
              draftSettings={editor.draftSettings}
              setDraftSettings={editor.setDraftSettings}
              availableCartridges={editor.availableCartridges}
              savingSettings={editor.savingSettings}
              onToggleMenu={() => editor.setMenuSlug(editor.menuSlug === m.slug ? null : m.slug)}
              onCloseMenu={() => editor.setMenuSlug(null)}
              onOpenCustomEditor={() => void editor.openCustomEditor(m.slug)}
              onResetToGlobal={() => void editor.resetToGlobal(m.slug)}
              onWarmup={onWarmup}
              onActivate={() => onActivate(m.id)}
              onRequestDelete={() => setModelToDelete(m)}
              onTogglePublish={onTogglePublishModel ? () => onTogglePublishModel(m.id) : undefined}
              onToggleRecommend={onToggleRecommendModel ? () => onToggleRecommendModel(m.id) : undefined}
              onSaveSettings={() => void editor.handleSaveSettings()}
              onAutoSavePaths={editor.handleAutoSavePaths}
            />
          ))}
        </div>
      )}

      {modelToDelete && (
        <InstalledModelDeleteModal
          model={modelToDelete}
          onCancel={() => setModelToDelete(null)}
          onConfirm={() => {
            if (onDeleteModel) onDeleteModel(modelToDelete.id);
            setModelToDelete(null);
          }}
        />
      )}
    </section>
  );
};

export default InstalledModelsList;
