/**
 * Simple Domain — Vista Principal /models (RELIC Models Hub)
 * Segmentada en 4 pestañas estrictas para evitar el muro vertical y saturación visual:
 * [Instalados | Recomendados | Explorador & Conversión | Telemetría & Consumo]
 */

import React, { useState } from 'react';
import { 
  AlertCircle, 
  ArrowLeft, 
  Cpu, 
  HardDrive, 
  RefreshCw, 
  CheckCircle2, 
  Sparkles, 
  FolderSearch, 
  Activity 
} from 'lucide-react';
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
import { ModelFilesBrowser } from '../components/models/ModelFilesBrowser';
import { TokenConsumptionSection } from '../components/models/TokenConsumptionSection';
import { UserRole } from '../services/controlPlaneService';

type ModelsTab = 'installed' | 'recommended' | 'explorer' | 'consumption';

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
  onDeleteStaging: (stagingId: string) => void;
  onCancelJob: () => void;
  onDismissJob: () => void;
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
  onDeleteStaging,
  onCancelJob,
}) => {
  const [activeTab, setActiveTab] = useState<ModelsTab>('installed');
  const isJobRunning = activeJob?.status === 'running';

  return (
    <main className="flex-1 overflow-y-auto bg-[#050508] p-3 sm:p-8 font-mono pb-20 sm:pb-8">
      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
        
        {/* Encabezado y telemetría de disco / motor */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#232736] pb-4">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onBackToChat}
              className="p-2 sm:px-3 sm:py-2 bg-[#101117] hover:bg-[#1a1b24] border border-[#232736] hover:border-cyber-red text-gray-200 hover:text-white rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red active:scale-95"
            >
              <ArrowLeft className="w-4 h-4 text-cyber-red shrink-0" />
              <span>VOLVER AL CHAT</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="p-1.5 sm:p-2 bg-[#101117] border border-cyber-red/50 rounded-lg shrink-0">
                <Cpu className="w-4 h-4 sm:w-5 sm:h-5 text-cyber-red" />
              </div>
              <div className="min-w-0">
                <h1 className="font-tech text-base sm:text-xl font-black text-white uppercase tracking-wider truncate">
                  Modelos & Checkpoints
                </h1>
                <p className="text-[11px] sm:text-xs text-gray-400 truncate">
                  Activo:{' '}
                  <strong className="text-gray-200">
                    {activeModel ? activeModel.displayName : 'Ninguno'}
                  </strong>{' '}
                  ·{' '}
                  <span className={engineOnline ? 'text-green-400 font-semibold' : 'text-gray-400'}>
                    {engineOnline ? (engineWarmedUp ? 'KV Caliente' : 'Requiere Warmup') : 'STANDBY'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0">
            {freeDiskGB !== null && (
              <div className="px-2.5 py-1.5 rounded-lg bg-[#0d0f17] border border-[#232736] text-[11px] sm:text-xs text-gray-300 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-cyber-red" />
                <span>{freeDiskGB} GB libres</span>
              </div>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="px-3 py-1.5 bg-[#101117] hover:bg-[#181922] border border-[#232736] hover:border-cyber-red text-gray-300 hover:text-white rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-cyber-red' : ''}`} />
              <span>ESCANEAR</span>
            </button>
          </div>
        </div>

        {/* Pestañas Segmentadas Estrictas (Sin 'Todo') */}
        <div className="flex items-center p-1 bg-[#0e1017] border border-[#232736] rounded-xl overflow-x-auto gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('installed')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'installed'
                ? 'bg-cyber-red text-white shadow-sm shadow-cyber-red/30'
                : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Instalados ({installed.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('recommended')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'recommended'
                ? 'bg-cyber-red text-white shadow-sm shadow-cyber-red/30'
                : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Recomendados ({recommended.length})</span>
          </button>

          {userRole !== 'user' && (
            <button
              type="button"
              onClick={() => setActiveTab('explorer')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'explorer'
                  ? 'bg-cyber-red text-white shadow-sm shadow-cyber-red/30'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
              }`}
            >
              <FolderSearch className="w-3.5 h-3.5" />
              <span>Explorador & Conversión</span>
              {staging.length > 0 && (
                <span className="px-1.5 py-0.2 bg-white/20 text-white rounded text-[10px]">
                  {staging.length}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('consumption')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'consumption'
                ? 'bg-cyber-red text-white shadow-sm shadow-cyber-red/30'
                : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Telemetría & Consumo</span>
          </button>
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

        {/* CONTENIDO SEGÚN PESTAÑA ACTIVA */}
        {activeTab === 'installed' && (
          <div className="space-y-4">
            <div className="p-3 bg-[#0a0c14] border border-[#1f2333] rounded-xl flex items-center justify-between text-xs text-gray-400">
              <p>Modelos listos en formato binario nativo <code className="text-cyber-red">.relic</code> cargados en memoria y listos para inferencia AVX.</p>
              <span className="text-[11px] font-mono text-gray-500">models/</span>
            </div>
            <InstalledModelsList
              models={installed}
              activeModelId={activeModelId}
              activeDraftModelId={activeDraftModelId}
              isSwitching={isSwitching}
              onActivate={onActivateModel}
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
              isBusy={Boolean(isJobRunning)}
              activeJob={activeJob}
              onCancelJob={onCancelJob}
              onDownload={onDownload}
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
              <p>Descarga modelos mediante repositorio HuggingFace / Git o analiza archivos Safetensors / GGUF locales para convertirlos a <code className="text-cyber-red">.relic</code>.</p>
            </div>

            {/* Bandeja de modelos en staging (descargados pendientes de conversión) */}
            <StagingModelsSection
              staging={staging}
              isBusy={Boolean(isJobRunning)}
              activeJob={activeJob}
              onCancelJob={onCancelJob}
              onConvert={onConvert}
              onResumeDownload={onDownload}
              onDeleteStaging={onDeleteStaging}
            />

            {/* Formulario de importación personalizada */}
            <CustomModelSourceForm isBusy={Boolean(isJobRunning)} onSubmitSource={onDownload} />

            {/* Explorador de archivos del sistema en models/ */}
            <ModelFilesBrowser
              isBusy={Boolean(isJobRunning)}
              onConvertTarget={(targetPath, quant, fwht) => onConvert({ targetPath, quant, fwht })}
              onActivateModel={onActivateModel}
              onJumpToRecommended={() => setActiveTab('recommended')}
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

      </div>
    </main>
  );
};

export default ModelsHubView;
