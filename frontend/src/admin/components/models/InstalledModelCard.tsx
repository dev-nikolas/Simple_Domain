import React from 'react';
import { Play } from 'lucide-react';
import { InstalledRelicModel, ModelSettings } from '../../../types/models';
import { ModelSettingsEditor } from './ModelSettingsEditor';
import { ModelVisibilityControl } from './ModelVisibilityControl';
import { InstalledModelCardMenu } from './InstalledModelCardMenu';
import { InstalledModelCardHeader } from './InstalledModelCardHeader';
import { Badge, Button, Card } from '../../../components/ui';

export interface InstalledModelCardProps {
  model: InstalledRelicModel;
  isActive: boolean;
  isDraft: boolean;
  isMenuOpen: boolean;
  isEditorOpen: boolean;
  isPublished: boolean;
  isRecommended: boolean;
  isTogglingPublish: boolean;
  isTogglingRecommend: boolean;
  isSwitching: boolean;
  isWarmingUp: boolean;
  hasPublishToggle: boolean;
  hasRecommendToggle: boolean;
  hasWarmup: boolean;
  hasDelete: boolean;
  showOriginBadge?: boolean;
  draftSettings: ModelSettings | null;
  setDraftSettings: React.Dispatch<React.SetStateAction<ModelSettings | null>>;
  availableCartridges: Array<{ id: string; name: string; chunkCount: number }>;
  savingSettings: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onOpenCustomEditor: () => void;
  onResetToGlobal: () => void;
  onWarmup?: () => void;
  onActivate: () => void;
  onRequestDelete: () => void;
  onTogglePublish?: () => void;
  onToggleRecommend?: () => void;
  onSaveSettings: () => void;
  onAutoSavePaths: (nextPaths: string[]) => Promise<void>;
}

export const InstalledModelCard: React.FC<InstalledModelCardProps> = ({
  model: m,
  isActive,
  isDraft,
  isMenuOpen,
  isEditorOpen,
  isPublished,
  isRecommended,
  isTogglingPublish,
  isTogglingRecommend,
  isSwitching,
  isWarmingUp,
  hasPublishToggle,
  hasRecommendToggle,
  hasWarmup,
  hasDelete,
  showOriginBadge = false,
  draftSettings,
  setDraftSettings,
  availableCartridges,
  savingSettings,
  onToggleMenu,
  onCloseMenu,
  onOpenCustomEditor,
  onResetToGlobal,
  onWarmup,
  onActivate,
  onRequestDelete,
  onTogglePublish,
  onToggleRecommend,
  onSaveSettings,
  onAutoSavePaths,
}) => (
  <div className="space-y-2">
    <Card
      surface={isActive ? 2 : 1}
      padding="sm"
      interactive={!isActive}
      className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      <InstalledModelCardHeader
        model={m}
        isActive={isActive}
        isLoadingState={isActive && (isSwitching || isWarmingUp)}
        isDraft={isDraft}
        showOriginBadge={showOriginBadge}
      />

      <div className="shrink-0 flex flex-wrap items-center gap-2">
        {hasPublishToggle && hasRecommendToggle && onTogglePublish && onToggleRecommend && (
          <ModelVisibilityControl
            isPublished={isPublished}
            isRecommended={isRecommended}
            busy={isTogglingPublish || isTogglingRecommend}
            onTogglePublish={onTogglePublish}
            onToggleRecommend={onToggleRecommend}
          />
        )}

        <InstalledModelCardMenu
          isMenuOpen={isMenuOpen}
          isEditorOpen={isEditorOpen}
          isActive={isActive}
          isSwitching={isSwitching}
          isWarmingUp={isWarmingUp}
          hasWarmup={hasWarmup}
          hasDelete={hasDelete}
          onToggleMenu={onToggleMenu}
          onCloseMenu={onCloseMenu}
          onOpenCustomEditor={onOpenCustomEditor}
          onResetToGlobal={onResetToGlobal}
          onWarmup={onWarmup}
          onActivate={onActivate}
          onRequestDelete={onRequestDelete}
        />

        {/* Ancho fijo para mantener alineado el control segmentado entre filas */}
        <div className="w-[108px] flex justify-end shrink-0">
          {isActive ? (
            <Badge tone="ok" className="w-full justify-center min-h-[36px]">
              En uso
            </Badge>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              disabled={isSwitching}
              onClick={onActivate}
              className="w-full"
            >
              <Play className="w-3.5 h-3.5 text-relic-muted" aria-hidden="true" />
              <span>Activar</span>
            </Button>
          )}
        </div>
      </div>
    </Card>

    {isEditorOpen && draftSettings && (
      <ModelSettingsEditor
        draftSettings={draftSettings}
        setDraftSettings={setDraftSettings}
        availableCartridges={availableCartridges}
        savingSettings={savingSettings}
        onSave={onSaveSettings}
        onAutoSavePaths={onAutoSavePaths}
      />
    )}
  </div>
);
