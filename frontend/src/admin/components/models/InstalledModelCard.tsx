import React from 'react';
import { CheckCircle2, Eye, EyeOff, Play, Star } from 'lucide-react';
import { InstalledRelicModel, ModelSettings } from '../../../types/models';
import { ModelSettingsEditor } from './ModelSettingsEditor';
import { ModelPolicySwitch } from './ModelPolicySwitch';
import { InstalledModelCardMenu } from './InstalledModelCardMenu';
import { InstalledModelCardHeader } from './InstalledModelCardHeader';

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
  <div>
    <div
      className={`rounded-2xl p-4 sm:p-5 border transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        isActive
          ? 'bg-surface-raised border-accent/50'
          : 'bg-surface border-white/10 hover:border-white/20 hover:bg-surface-raised'
      }`}
    >
      <InstalledModelCardHeader
        model={m}
        isActive={isActive}
        isDraft={isDraft}
        isPublished={isPublished}
        hasPublishToggle={hasPublishToggle}
      />

      <div className="shrink-0 flex flex-wrap items-center gap-2">
        {hasPublishToggle && onTogglePublish && (
          <ModelPolicySwitch
            checked={isPublished}
            disabled={isTogglingPublish}
            label="Visible para usuarios"
            title={isPublished ? 'Ocultar modelo para usuarios finales' : 'Publicar modelo para usuarios finales'}
            activeClass="bg-cyan-950/40 border-cyan-500/50 text-cyan-200 hover:bg-cyan-950/70"
            trackClass="bg-cyan-500"
            icon={isPublished ? <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 text-gray-500 shrink-0" />}
            onClick={onTogglePublish}
          />
        )}

        {hasRecommendToggle && onToggleRecommend && (
          <ModelPolicySwitch
            checked={isRecommended}
            disabled={isTogglingRecommend || !isPublished}
            label="Recomendado global"
            title={
              !isPublished
                ? 'Publica el modelo primero para marcarlo como recomendado global'
                : isRecommended
                  ? 'Quitar de recomendados globales'
                  : 'Marcar como recomendado global'
            }
            activeClass="bg-amber-950/40 border-amber-500/50 text-amber-200 hover:bg-amber-950/70"
            trackClass="bg-amber-500"
            icon={<Star className={`w-3.5 h-3.5 shrink-0 ${isRecommended ? 'text-amber-400 fill-amber-400' : 'text-gray-500'}`} />}
            onClick={onToggleRecommend}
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

        {isActive ? (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Activo · En memoria</span>
          </span>
        ) : (
          <button
            type="button"
            disabled={isSwitching}
            onClick={onActivate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-accent-muted hover:bg-accent disabled:opacity-50 text-white text-xs font-medium transition-all duration-200 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Activar</span>
          </button>
        )}
      </div>
    </div>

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
