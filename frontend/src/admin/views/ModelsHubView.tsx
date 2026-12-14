/**
 * Simple Domain — Vista Principal /models (RELIC Models Hub)
 * Segmentada en 4 pestañas estrictas para evitar el muro vertical y saturación visual:
 * [Instalados | Recomendados | Explorador & Conversión | Telemetría & Consumo]
 */

import React from 'react';
import { AlertCircle } from 'lucide-react';
import {
  InstalledRelicModel,
  ModelJobSnapshot,
  RecommendedModelItem,
  StagingModelItem,
} from '../../types/models';
import { ModelsPolicy, UserRole } from '../../services/controlPlaneService';
import { ModelsHubHeader, ModelsHubTabBar } from './sections/ModelsHubHeaderSection';
import { ModelsHubTabsContent } from './sections/ModelsHubTabsContent';
import { AdminCloudProvidersSection } from '../components/models/AdminCloudProvidersSection';
import { ModelOriginFilterBar, inferModelOrigin, ModelOriginBadge } from '../../components/models/ModelOriginBadge';
import { HardwareTierEstimatorCard } from '../../components/models/HardwareTierEstimatorCard';
import { StorageBreakdownCard } from '../../components/models/StorageBreakdownCard';
import { FormatPolicyAndLimitsCard } from '../../components/models/FormatPolicyAndLimitsCard';
import type { ModelOrigin } from '../../types/externalProviders';
import { useModelHubConfig } from '../../hooks/useModelHubConfig';

interface ModelsHubViewProps {
  userRole?: UserRole;
  onBackToChat: () => void;
  installed: InstalledRelicModel[];
  staging: StagingModelItem[];
  recommended: RecommendedModelItem[];
  activeModel: InstalledRelicModel | null;
  activeModelId: string | null;
  activeDraftModelId: string | null;
  engineOnline: boolean;
  engineWarmedUp?: boolean;
  freeDiskGB: number | null;
  isLoading: boolean;
  isSwitching: boolean;
  isWarmingUp?: boolean;
  activeJob: ModelJobSnapshot | null;
  actionError: string | null;
  onClearError: () => void;
  onRefresh: () => void;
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
  onDismissJob?: () => void;
  modelsPolicy?: ModelsPolicy | null;
  onTogglePublishModel?: (modelId: string) => void;
  onToggleRecommendModel?: (modelId: string) => void;
  onToggleUserRecommendModel?: (userId: string, modelId: string, enabled: boolean) => void;
  togglingPublishModelId?: string | null;
  togglingRecommendModelId?: string | null;
  togglingUserModelKey?: string | null;
}

export const ModelsHubView: React.FC<ModelsHubViewProps> = ({
  userRole = 'admin',
  onBackToChat,
  installed,
  staging,
  recommended,
  activeModel,
  activeModelId,
  activeDraftModelId,
  engineOnline,
  engineWarmedUp = false,
  freeDiskGB,
  isLoading,
  isSwitching,
  isWarmingUp = false,
  activeJob,
  actionError,
  onClearError,
  onRefresh,
  onWarmup,
  onDownload,
  onConvert,
  onActivateModel,
  onDeleteInstalledModel,
  onDeleteStaging,
  onCancelJob,
  modelsPolicy = null,
  onTogglePublishModel,
  onToggleRecommendModel,
  onToggleUserRecommendModel,
  togglingPublishModelId = null,
  togglingRecommendModelId = null,
  togglingUserModelKey = null,
}) => {
  const { activeTab, setActiveTab, autoOpenGlobalConfig } = useModelHubConfig();
  const isJobRunning = activeJob?.status === 'running';
  const [originFilter, setOriginFilter] = React.useState<'all' | ModelOrigin>('all');
  const filteredInstalled = React.useMemo(
    () => installed.filter((m) => originFilter === 'all' || inferModelOrigin(m.id, (m as { origin?: ModelOrigin }).origin) === originFilter),
    [installed, originFilter]
  );

  return (
    <main className="flex-1 overflow-y-auto bg-canvas p-3 sm:p-8 font-sans pb-20 sm:pb-8">
      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
        <ModelsHubHeader
          onBackToChat={onBackToChat}
          activeModel={activeModel}
          engineOnline={engineOnline}
          engineWarmedUp={engineWarmedUp}
          freeDiskGB={freeDiskGB}
          isLoading={isLoading}
          onRefresh={onRefresh}
        />

        <ModelsHubTabBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          installedCount={installed.length}
          recommendedCount={recommended.length}
          staging={staging}
          userRole={userRole}
        />

        {actionError && (
          <div className="p-4 rounded-2xl bg-accent-muted/15 border border-accent/40 flex items-center justify-between gap-3 text-xs text-danger-soft">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-accent-soft shrink-0" />
              <span className="select-text">{actionError}</span>
            </div>
            <button
              type="button"
              onClick={onClearError}
              className="px-3 py-1 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <ModelOriginFilterBar selected={originFilter} onSelect={setOriginFilter} />
          {filteredInstalled.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {filteredInstalled.slice(0, 4).map((m) => (
                <ModelOriginBadge
                  key={m.id}
                  origin={inferModelOrigin(m.id, (m as { origin?: ModelOrigin }).origin)}
                  blockedReason={(m as { blockedReason?: string | null }).blockedReason}
                />
              ))}
            </div>
          )}
        </div>

        <ModelsHubTabsContent
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          userRole={userRole}
          installed={filteredInstalled}
          staging={staging}
          recommended={recommended}
          activeModelId={activeModelId}
          activeDraftModelId={activeDraftModelId}
          isSwitching={isSwitching}
          isWarmingUp={isWarmingUp}
          activeJob={activeJob}
          isJobRunning={Boolean(isJobRunning)}
          onWarmup={onWarmup}
          onDownload={onDownload}
          onConvert={onConvert}
          onActivateModel={onActivateModel}
          onDeleteInstalledModel={onDeleteInstalledModel}
          onDeleteStaging={onDeleteStaging}
          onCancelJob={onCancelJob}
          autoOpenGlobalConfig={autoOpenGlobalConfig}
          modelsPolicy={modelsPolicy}
          onTogglePublishModel={onTogglePublishModel}
          onToggleRecommendModel={onToggleRecommendModel}
          onToggleUserRecommendModel={onToggleUserRecommendModel}
          togglingPublishModelId={togglingPublishModelId}
          togglingRecommendModelId={togglingRecommendModelId}
          togglingUserModelKey={togglingUserModelKey}
        />

        {userRole === 'admin' && (
          <>
            <FormatPolicyAndLimitsCard />
            <StorageBreakdownCard />
            <HardwareTierEstimatorCard />
            <AdminCloudProvidersSection />
          </>
        )}
      </div>
    </main>
  );
};

export default ModelsHubView;
