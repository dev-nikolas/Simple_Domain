/**
 * Simple Domain — Vista Principal /models (RELIC Models Hub)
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
import { ModelsHubHeader, ModelsHubTabBar, ModelsTab } from './sections/ModelsHubHeaderSection';
import { ModelsHubTabsContent } from './sections/ModelsHubTabsContent';
import { ModelOriginFilterBar, inferModelOrigin } from '../../components/models/ModelOriginBadge';
import type { ModelOrigin } from '../../types/externalProviders';
import { useModelHubConfig } from '../../hooks/useModelHubConfig';
import { detectBrowserTopology } from '../../utils/connectionTopology';
import { Button, Card, Skeleton } from '../../components/ui';

const TAB_TO_ROUTE: Record<ModelsTab, string> = {
  installed: '/admin/models',
  add: '/admin/models/catalog',
  cartridges: '/admin/models/cartridges',
};

function routeToTab(route?: string): ModelsTab | null {
  if (!route) return null;
  if (route.startsWith('/admin/models/cartridges')) return 'cartridges';
  if (route.startsWith('/admin/models/catalog') || route.startsWith('/admin/models/explorer')) return 'add';
  if (route.startsWith('/admin/models')) return 'installed';
  return null;
}

interface ModelsHubViewProps {
  userRole?: UserRole;
  currentRoute?: string;
  onNavigateRoute?: (route: string) => void;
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
  currentRoute,
  onNavigateRoute,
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
  const { activeTab: localTab, setActiveTab: setLocalTab, autoOpenGlobalConfig } = useModelHubConfig();
  const routeTab = userRole === 'admin' ? routeToTab(currentRoute) : null;
  const activeTab = routeTab || localTab;
  const handleSelectTab = React.useCallback((tab: ModelsTab) => {
    setLocalTab(tab);
    if (userRole === 'admin' && onNavigateRoute) {
      onNavigateRoute(TAB_TO_ROUTE[tab]);
    }
  }, [onNavigateRoute, setLocalTab, userRole]);
  const isJobRunning = activeJob?.status === 'running';
  const topo = React.useMemo(() => detectBrowserTopology(), []);
  const [originFilter, setOriginFilter] = React.useState<'all' | ModelOrigin>('all');
  const filteredInstalled = React.useMemo(
    () => installed.filter((m) => originFilter === 'all' || inferModelOrigin(m.id, (m as { origin?: ModelOrigin }).origin, topo.hostModelOrigin) === originFilter),
    [installed, originFilter, topo.hostModelOrigin],
  );
  const originCounts = React.useMemo(() => {
    let local = 0;
    let vps = 0;
    let cloud = 0;
    for (const m of installed) {
      const origin = inferModelOrigin(m.id, (m as { origin?: ModelOrigin }).origin, topo.hostModelOrigin);
      if (origin === 'local') local += 1;
      else if (origin === 'vps') vps += 1;
      else cloud += 1;
    }
    return { local, vps, cloud };
  }, [installed, topo.hostModelOrigin]);

  return (
    <main className="flex-1 overflow-y-auto bg-relic-bg p-4 sm:p-6 font-sans pb-20 sm:pb-8">
      <div className="max-w-6xl mx-auto space-y-6">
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
          onSelectTab={handleSelectTab}
          installedCount={installed.length}
          recommendedCount={recommended.length}
          staging={staging}
          userRole={userRole}
        />

        {actionError && (
          <div
            role="alert"
            className="p-4 rounded-card bg-relic-danger-subtle border border-relic-danger/40 flex items-center justify-between gap-3 text-sm text-relic-danger"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="select-text">{actionError}</span>
            </div>
            <Button variant="ghost" size="sm" onClick={onClearError}>
              Cerrar
            </Button>
          </div>
        )}

        {activeTab === 'installed' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ModelOriginFilterBar selected={originFilter} onSelect={setOriginFilter} />
            {installed.length > 0 && (
              <span className="text-xs text-relic-muted">
                {topo.isRemoteWebClient ? `Servidor (${topo.host}): ${originCounts.vps}` : `${originCounts.local} en local`} · {originCounts.cloud} en la nube
              </span>
            )}
          </div>
        )}

        {activeTab === 'installed' && isLoading && installed.length === 0 ? (
          <div className="space-y-3" aria-label="Cargando modelos instalados">
            <Card surface={2} padding="md" className="space-y-4">
              <Skeleton className="h-6 w-56" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            </Card>
            <Card surface={1} padding="sm"><Skeleton className="h-12 w-full" /></Card>
            <Card surface={1} padding="sm"><Skeleton className="h-12 w-full" /></Card>
          </div>
        ) : (
          <ModelsHubTabsContent
            activeTab={activeTab}
            initialAddSource={currentRoute?.startsWith('/admin/models/explorer') ? 'server' : 'catalog'}
            onSelectTab={handleSelectTab}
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
        )}
      </div>
    </main>
  );
};

export default ModelsHubView;
