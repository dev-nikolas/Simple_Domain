import React, { useEffect, useState } from 'react';
import {
  InstalledRelicModel,
  ModelJobSnapshot,
  RecommendedModelItem,
  StagingModelItem,
} from '../../../types/models';
import { RecommendedModelsGrid } from '../../components/models/RecommendedModelsGrid';
import { CustomModelSourceForm } from '../../components/models/CustomModelSourceForm';
import { StagingModelsSection } from '../../components/models/StagingModelsSection';
import { InstalledModelsList } from '../../components/models/InstalledModelsList';
import { ModelUserRecommendationsPanel } from '../../components/models/ModelUserRecommendationsPanel';
import { ModelFilesBrowser } from '../../components/models/ModelFilesBrowser';
import { CartridgesTabSection } from '../../components/models/CartridgesTabSection';
import { ModelsPolicy, UserRole } from '../../../services/controlPlaneService';
import { SegmentedControl, SegmentedOption } from '../../../components/ui';
import { ModelsTab } from './ModelsHubHeaderSection';

type AddSource = 'catalog' | 'huggingface' | 'server';

const SOURCE_OPTIONS: SegmentedOption<AddSource>[] = [
  { value: 'catalog', label: 'Catálogo recomendado' },
  { value: 'huggingface', label: 'Hugging Face / Git' },
  { value: 'server', label: 'Carpetas del servidor' },
];

interface ModelsHubTabsContentProps {
  activeTab: ModelsTab;
  initialAddSource?: AddSource;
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
  initialAddSource = 'catalog',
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
}) => {
  const [addSource, setAddSource] = useState<AddSource>(initialAddSource);
  useEffect(() => { setAddSource(initialAddSource); }, [initialAddSource]);

  return (
    <>
      {activeTab === 'installed' && (
        <div className="space-y-6">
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

      {activeTab === 'add' && (
        <div className="space-y-6">
          {userRole !== 'user' && (
            <SegmentedControl
              ariaLabel="Fuente para añadir modelos"
              options={SOURCE_OPTIONS}
              value={addSource}
              onChange={setAddSource}
              equalWidth={false}
            />
          )}

          {staging.length > 0 && userRole !== 'user' && (
            <StagingModelsSection
              staging={staging}
              isBusy={isJobRunning}
              activeJob={activeJob}
              onCancelJob={onCancelJob}
              onConvert={onConvert}
              onResumeDownload={onDownload}
              onDeleteStaging={onDeleteStaging}
            />
          )}

          {addSource === 'catalog' && (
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
          )}

          {addSource === 'huggingface' && userRole !== 'user' && (
            <CustomModelSourceForm
              isBusy={isJobRunning}
              onSubmitSource={onDownload}
              activeJob={activeJob}
              onCancelJob={onCancelJob}
            />
          )}

          {addSource === 'server' && userRole !== 'user' && (
            <ModelFilesBrowser
              isBusy={isJobRunning}
              onConvertTarget={(targetPath, quant, fwht) => onConvert({ targetPath, quant, fwht })}
              onActivateModel={onActivateModel}
              onJumpToRecommended={() => setAddSource('catalog')}
            />
          )}
        </div>
      )}

      {activeTab === 'cartridges' && userRole !== 'user' && <CartridgesTabSection />}
    </>
  );
};
