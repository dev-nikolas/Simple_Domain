import React, { useState } from 'react';
import { HardDrive, Loader2, Settings, X } from 'lucide-react';
import { InstalledRelicModel } from '../../../types/models';
import { GlobalModelsSettingsCard } from './GlobalModelsSettingsCard';
import { InstalledModelCard } from './InstalledModelCard';
import { InstalledModelDeleteModal } from './InstalledModelDeleteModal';
import { ActiveModelHeroCard } from './ActiveModelHeroCard';
import { ActivateModelConfirmModal } from './ActivateModelConfirmModal';
import { inferModelOrigin } from '../../../components/models/ModelOriginBadge';
import type { ModelOrigin } from '../../../types/externalProviders';
import { useModelSettingsEditor } from '../../../hooks/useModelSettingsEditor';
import { Button, Card } from '../../../components/ui';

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
  const [modelToActivate, setModelToActivate] = useState<InstalledRelicModel | null>(null);
  const [showGlobalSettings, setShowGlobalSettings] = useState<boolean>(autoOpenGlobalConfig);
  const editor = useModelSettingsEditor();

  const activeModel = models.find((m) => m.id === activeModelId) ?? null;
  const distinctOrigins = new Set(
    models.map((m) => inferModelOrigin(m.id, (m as { origin?: ModelOrigin }).origin)),
  );
  const showOriginBadge = distinctOrigins.size > 1;

  return (
    <section aria-labelledby="installed-models-heading" className="space-y-6">
      <ActiveModelHeroCard
        model={activeModel}
        isWarmingUp={isWarmingUp}
        isSwitching={isSwitching}
        onWarmup={onWarmup}
      />

      {isSwitching && (
        <Card surface={1} padding="sm" bordered role="status" className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-relic-text font-medium">
            <Loader2 className="w-4 h-4 animate-spin text-relic-muted" aria-hidden="true" />
            <span>Cargando modelo en memoria del servidor…</span>
          </div>
          <div className="h-1.5 w-full rounded-badge bg-relic-bg overflow-hidden">
            <div className="h-full w-2/3 rounded-badge bg-relic-accent animate-pulse" />
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="installed-models-heading"
            className="text-base font-semibold text-relic-text flex items-center gap-2"
          >
            <HardDrive className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
            <span>
              Modelos instalados{' '}
              <span className="font-mono text-sm text-relic-muted">({models.length})</span>
            </span>
          </h2>
          <p className="text-xs text-relic-muted">
            Define la visibilidad de cada modelo y cuál está cargado para el equipo.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowGlobalSettings((v) => !v)}
          aria-expanded={showGlobalSettings}
        >
          {showGlobalSettings ? (
            <X className="w-4 h-4 text-relic-muted" aria-hidden="true" />
          ) : (
            <Settings className="w-4 h-4 text-relic-muted" aria-hidden="true" />
          )}
          <span>Ajustes generales</span>
        </Button>
      </div>

      {showGlobalSettings && <GlobalModelsSettingsCard autoOpen={true} />}

      {models.length === 0 ? (
        <Card surface={1} padding="lg" bordered className="text-center text-sm text-relic-muted">
          No hay modelos instalados todavía. Agrega uno desde la pestaña{' '}
          <strong className="text-relic-text font-medium">Añadir modelo</strong>.
        </Card>
      ) : (
        <div className="space-y-3">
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
              showOriginBadge={showOriginBadge}
              draftSettings={editor.draftSettings}
              setDraftSettings={editor.setDraftSettings}
              availableCartridges={editor.availableCartridges}
              savingSettings={editor.savingSettings}
              onToggleMenu={() => editor.setMenuSlug(editor.menuSlug === m.slug ? null : m.slug)}
              onCloseMenu={() => editor.setMenuSlug(null)}
              onOpenCustomEditor={() => void editor.openCustomEditor(m.slug)}
              onResetToGlobal={() => void editor.resetToGlobal(m.slug)}
              onWarmup={onWarmup}
              onActivate={() => setModelToActivate(m)}
              onRequestDelete={() => setModelToDelete(m)}
              onTogglePublish={onTogglePublishModel ? () => onTogglePublishModel(m.id) : undefined}
              onToggleRecommend={onToggleRecommendModel ? () => onToggleRecommendModel(m.id) : undefined}
              onSaveSettings={() => void editor.handleSaveSettings()}
              onAutoSavePaths={editor.handleAutoSavePaths}
            />
          ))}
        </div>
      )}

      <ActivateModelConfirmModal
        model={modelToActivate}
        activeModelName={activeModel?.displayName || null}
        onCancel={() => setModelToActivate(null)}
        onConfirm={(m) => onActivate(m.id)}
      />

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
