import React from 'react';
import {
  InstalledRelicModel,
  ModelJobSnapshot,
  RecommendedModelItem,
  StagingModelItem,
} from '../../../types/models';
import { RecommendedModelsGrid } from '../../components/models/RecommendedModelsGrid';
import { HfTokenSettingsCard } from '../../components/models/HfTokenSettingsCard';
import { ResourceBudgetCard } from '../../components/models/ResourceBudgetCard';
import { CustomModelSourceForm } from '../../components/models/CustomModelSourceForm';
import { StagingModelsSection } from '../../components/models/StagingModelsSection';
import { InstalledModelsList } from '../../components/models/InstalledModelsList';
import { ModelUserRecommendationsPanel } from '../../components/models/ModelUserRecommendationsPanel';
import { ModelFilesBrowser } from '../../components/models/ModelFilesBrowser';
import { ModelsPolicy, UserRole } from '../../../services/controlPlaneService';
import { ModelsTab } from './ModelsHubHeaderSection';

interface ModelsHubTabsContentProps {
  activeTab: ModelsTab;
  onSelectTab: (tab: ModelsTab) => void;
  userRole: UserRole;
  installed: InstalledRelicModel[];
  staging: StagingModelItem[];
  recommended: RecommendedModelItem[];
  activeModelId: string | null;
  activeDraftModelId: string | null;
  isSwitching: boolean;
  isWarmingUp: boolean;
  activeJob: ModelJobSnapshot | null;
  isJobRunning: boolean;
  onWarmup?: () => void;
  onDownload: (source: string, hfToken?: string) => void;
  onConvert: (params: {
    stagingId?: string;
    targetPath?: string;
    quant: 'q4_0_4x4' | 'int8_row';
    fwht: boolean;
    removeStagingAfter?: boolean;
    autoWarmup?: boolean;
  }) => void;
  onActivateModel: (modelId: string) => void;
  onDeleteInstalledModel?: (modelId: string) => void;
  onDeleteStaging: (stagingId: string) => void;
  onCancelJob: () => void;
  autoOpenGlobalConfig?: boolean;
  modelsPolicy?: ModelsPolicy | null;
  onTogglePublishModel?: (modelId: string) => void;
  onToggleRecommendModel?: (modelId: string) => void;
  onToggleUserRecommendModel?: (userId: string, modelId: string, enabled: boolean) => void;
  togglingPublishModelId?: string | null;
  togglingRecommendModelId?: string | null;
  togglingUserModelKey?: string | null;
}

export const ModelsHubTabsContent: React.FC<ModelsHubTabsContentProps> = ({
  activeTab,
  onSelectTab,
  userRole,
  installed,
  staging,
  recommended,
  activeModelId,
  activeDraftModelId,
  isSwitching,
  isWarmingUp,
  activeJob,
  isJobRunning,
  onWarmup,
  onDownload,
  onConvert,
  onActivateModel,
  onDeleteInstalledModel,
  onDeleteStaging,
  onCancelJob,
  autoOpenGlobalConfig = false,
  modelsPolicy = null,
  onTogglePublishModel,
  onToggleRecommendModel,
  onToggleUserRecommendModel,
  togglingPublishModelId = null,
  togglingRecommendModelId = null,
  togglingUserModelKey = null,
}) => (
  <>
    {activeTab === 'installed' && (
      <div className="space-y-4">
        <InstalledModelsList
          models={installed}
          activeModelId={activeModelId}
          activeDraftModelId={activeDraftModelId}
          isSwitching={isSwitching}
          onActivate={onActivateModel}
          onDeleteModel={onDeleteInstalledModel}
          onWarmup={onWarmup}
          isWarmingUp={isWarmingUp}
          autoOpenGlobalConfig={autoOpenGlobalConfig}
          enabledModels={modelsPolicy?.enabledModels ?? []}
          globalRecommended={modelsPolicy?.globalRecommended ?? []}
          onTogglePublishModel={onTogglePublishModel}
          onToggleRecommendModel={onToggleRecommendModel}
          togglingPublishModelId={togglingPublishModelId}
          togglingRecommendModelId={togglingRecommendModelId}
        />
        {userRole === 'admin' && onToggleUserRecommendModel && (
          <ModelUserRecommendationsPanel
            installedModels={installed}
            enabledModels={modelsPolicy?.enabledModels ?? []}
            recommendedByUser={modelsPolicy?.recommendedByUser ?? {}}
            onToggleUserRecommend={onToggleUserRecommendModel}
            togglingKey={togglingUserModelKey}
          />
        )}
      </div>
    )}

    {activeTab === 'recommended' && (
      <div className="space-y-4">
        {userRole === 'admin' && <HfTokenSettingsCard />}
        {userRole === 'admin' && <ResourceBudgetCard />}
        <RecommendedModelsGrid
          items={recommended}
          isBusy={isJobRunning}
          activeModelId={activeModelId}
          activeJob={activeJob}
          onCancelJob={onCancelJob}
          onDownload={onDownload}
          onActivateModel={onActivateModel}
          onQuickConvert={(rec, autoWarmup = true) => {
            if (rec.stagingId) {
              onConvert({
                stagingId: rec.stagingId,
                quant: rec.recommendedQuant,
                fwht: rec.recommendedFwht,
                removeStagingAfter: true,
                autoWarmup,
              });
            }
          }}
        />
      </div>
    )}

    {activeTab === 'explorer' && userRole !== 'user' && (
      <div className="space-y-6">
        <div className="p-4 bg-surface border border-white/10 rounded-2xl text-xs text-gray-400">
          <p>
            Descarga modelos mediante repositorio HuggingFace / Git o analiza archivos Safetensors / GGUF locales para convertirlos a <code className="text-accent-soft font-mono">.relic</code>.
          </p>
        </div>
        <StagingModelsSection
          staging={staging}
          isBusy={isJobRunning}
          activeJob={activeJob}
          onCancelJob={onCancelJob}
          onConvert={onConvert}
          onResumeDownload={onDownload}
          onDeleteStaging={onDeleteStaging}
        />
        <CustomModelSourceForm
          isBusy={isJobRunning}
          onSubmitSource={onDownload}
          activeJob={activeJob}
          onCancelJob={onCancelJob}
        />
        <ModelFilesBrowser
          isBusy={isJobRunning}
          onConvertTarget={(targetPath, quant, fwht) => onConvert({ targetPath, quant, fwht })}
          onActivateModel={onActivateModel}
          onJumpToRecommended={() => onSelectTab('recommended')}
        />
      </div>
    )}
  </>
);
