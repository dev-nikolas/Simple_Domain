/**
 * Simple Domain — Vista Principal /models (RELIC Models Hub)
 * Principio de Responsabilidad Única (SRP): Composición limpia de secciones de modelos.
 */

import React from 'react';
import { AlertCircle, ArrowLeft, Cpu, HardDrive, RefreshCw } from 'lucide-react';
import {
  InstalledRelicModel,
  ModelJobSnapshot,
  RecommendedModelItem,
  StagingModelItem,
} from '../types/models';
import { RecommendedModelsGrid } from '../components/models/RecommendedModelsGrid';
import { CustomModelSourceForm } from '../components/models/CustomModelSourceForm';
import { StagingModelsSection } from '../components/models/StagingModelsSection';
import { InstalledModelsList } from '../components/models/InstalledModelsList';
import { ConversionProgressModal } from '../components/models/ConversionProgressModal';
import { ModelFilesBrowser } from '../components/models/ModelFilesBrowser';
import { TokenConsumptionSection } from '../components/models/TokenConsumptionSection';

interface ModelsHubViewProps {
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
  onDownload: (source: string) => void;
  onConvert: (params: {
    stagingId?: string;
    targetPath?: string;
    quant: 'q4_0_4x4' | 'int8_row';
    fwht: boolean;
    removeStagingAfter?: boolean;
  }) => void;
  onActivateModel: (modelId: string) => void;
  onDeleteStaging: (stagingId: string) => void;
  onCancelJob: () => void;
  onDismissJob: () => void;
}

export const ModelsHubView: React.FC<ModelsHubViewProps> = ({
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
  onDeleteStaging,
  onCancelJob,
  onDismissJob,
}) => {
  const isJobRunning = activeJob?.status === 'running';

  return (
    <main className="flex-1 overflow-y-auto bg-[#050508] p-4 sm:p-8 font-mono">
      <div className="max-w-7xl mx-auto space-y-6 pb-8">
        {/* Encabezado y telemetría de disco / motor */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#232736] pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToChat}
              className="p-2 bg-[#101117] hover:bg-[#1a1b24] border border-[#232736] hover:border-cyber-red text-gray-200 hover:text-white rounded-lg transition-colors cursor-pointer flex items-center gap-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red"
            >
              <ArrowLeft className="w-4 h-4 text-cyber-red" />
              <span>VOLVER AL CHAT</span>
            </button>

            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-[#101117] border border-cyber-red/50 rounded-lg">
                <Cpu className="w-5 h-5 text-cyber-red" />
              </div>
              <div>
                <h1 className="font-tech text-lg sm:text-xl font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <span>Modelos & Checkpoints</span>
                </h1>
                <p className="text-xs text-gray-400">
                  Activo:{' '}
                  <strong className="text-gray-200">
                    {activeModel ? activeModel.displayName : 'Ninguno'}
                  </strong>{' '}
                  · Motor C99:{' '}
                  <span className={engineOnline ? 'text-white font-semibold' : 'text-gray-400'}>
                    {engineOnline ? (engineWarmedUp ? 'ONLINE (KV Caliente)' : 'ONLINE (Requiere Warmup)') : 'STANDBY'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {freeDiskGB !== null && (
              <div className="px-3 py-2 rounded-lg bg-[#0d0f17] border border-[#232736] text-xs text-gray-300 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-cyber-red" />
                <span>{freeDiskGB} GB libres</span>
              </div>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="px-3 py-2 bg-[#101117] hover:bg-[#181922] border border-[#232736] hover:border-cyber-red text-gray-300 hover:text-white rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-cyber-red' : ''}`} />
              <span>ESCANEAR</span>
            </button>
          </div>
        </div>

        {/* Alerta de error de acción si aplica */}
        {actionError && (
          <div className="p-3.5 rounded-xl bg-red-950/50 border border-cyber-red flex items-center justify-between gap-3 text-xs text-red-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-cyber-red shrink-0" />
              <span className="select-text">{actionError}</span>
            </div>
            <button
              type="button"
              onClick={onClearError}
              className="px-2 py-1 rounded bg-black/40 hover:bg-black/60 text-gray-200 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Telemetría y Consumo de Tokens */}
        <TokenConsumptionSection
          engineOnline={engineOnline}
          engineWarmedUp={engineWarmedUp}
          onWarmup={onWarmup}
          isWarmingUp={isWarmingUp}
        />

        {/* Paso 2: Bandeja de descargados pendientes de conversión */}
        <StagingModelsSection
          staging={staging}
          isBusy={Boolean(isJobRunning)}
          onConvert={onConvert}
          onResumeDownload={onDownload}
          onDeleteStaging={onDeleteStaging}
        />

        {/* Recomendados de Qwen auditados */}
        <RecommendedModelsGrid
          items={recommended}
          isBusy={Boolean(isJobRunning)}
          onDownload={onDownload}
          onQuickConvert={(rec) => {
            if (rec.stagingId) {
              onConvert({
                stagingId: rec.stagingId,
                quant: rec.recommendedQuant,
                fwht: rec.recommendedFwht,
              });
            }
          }}
        />

        {/* Importador propio por enlace / git clone */}
        <CustomModelSourceForm isBusy={Boolean(isJobRunning)} onSubmitSource={onDownload} />

        {/* Explorador de archivos en models/ (Análisis O(1) + Conversión manual) */}
        <ModelFilesBrowser
          isBusy={Boolean(isJobRunning)}
          onConvertTarget={(targetPath, quant, fwht) => onConvert({ targetPath, quant, fwht })}
          onActivateModel={onActivateModel}
          onJumpToRecommended={() => {
            document.getElementById('recommended-heading')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* Biblioteca local models/ */}
        <InstalledModelsList
          models={installed}
          activeModelId={activeModelId}
          activeDraftModelId={activeDraftModelId}
          isSwitching={isSwitching}
          onActivate={onActivateModel}
        />
      </div>

      {/* Pantalla de carga / progreso de conversión y descarga */}
      <ConversionProgressModal job={activeJob} onCancel={onCancelJob} onClose={onDismissJob} />
    </main>
  );
};

export default ModelsHubView;
