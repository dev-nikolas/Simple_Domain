import React from 'react';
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
import { ModelFilesBrowser } from '../../components/models/ModelFilesBrowser';
import { TokenConsumptionSection } from '../../components/models/TokenConsumptionSection';
import { UserRole } from '../../../services/controlPlaneService';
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
  engineOnline: boolean;
  engineWarmedUp: boolean;
  isSwitching: boolean;
  isWarmingUp: boolean;
  activeJob: ModelJobSnapshot | null;
  isJobRunning: boolean;
  onWarmup?: () => void;
  onDownload: (source: string) => void;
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
  engineOnline,
  engineWarmedUp,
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
}) => (
  <>
    {activeTab === 'installed' && (
      <div className="space-y-4">
        <div className="p-3 bg-[#0a0c14] border border-[#1f2333] rounded-xl flex items-center justify-between text-xs text-gray-400">
          <p>
            Modelos listos en formato binario nativo <code className="text-cyber-red">.relic</code> cargados en memoria y listos para inferencia AVX.
          </p>
          <span className="text-[11px] font-mono text-gray-500">models/</span>
        </div>
        <InstalledModelsList
          models={installed}
          activeModelId={activeModelId}
          activeDraftModelId={activeDraftModelId}
          isSwitching={isSwitching}
          onActivate={onActivateModel}
          onDeleteModel={onDeleteInstalledModel}
        />
      </div>
    )}

    {activeTab === 'recommended' && (
      <div className="space-y-4">
        <div className="p-3 bg-[#0a0c14] border border-[#1f2333] rounded-xl text-xs text-gray-400">
          <p>Puntos de control verificados de la familia Qwen2.5 con cuantización calibrada (q4_0_4x4 y Hadamard FWHT) para CPU local.</p>
        </div>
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
        <div className="p-3 bg-[#0a0c14] border border-[#1f2333] rounded-xl text-xs text-gray-400">
          <p>
            Descarga modelos mediante repositorio HuggingFace / Git o analiza archivos Safetensors / GGUF locales para convertirlos a <code className="text-cyber-red">.relic</code>.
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

    {activeTab === 'consumption' && (
      <div className="space-y-4">
        <div className="p-3 bg-[#0a0c14] border border-[#1f2333] rounded-xl text-xs text-gray-400">
          <p>Métricas de latencia token a token, estado de memoria de caché KV y telemetría de inferencia local.</p>
        </div>
        <TokenConsumptionSection
          userRole={userRole}
          engineOnline={engineOnline}
          engineWarmedUp={engineWarmedUp}
          onWarmup={onWarmup}
          isWarmingUp={isWarmingUp}
        />
      </div>
    )}
  </>
);
