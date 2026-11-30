import React from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  FolderSearch,
  HardDrive,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { InstalledRelicModel, StagingModelItem } from '../../../types/models';
import { UserRole } from '../../../services/controlPlaneService';

export type ModelsTab = 'installed' | 'recommended' | 'explorer' | 'consumption';

export const ModelsHubHeader: React.FC<{
  onBackToChat: () => void;
  activeModel: InstalledRelicModel | null;
  engineOnline: boolean;
  engineWarmedUp: boolean;
  freeDiskGB: number | null;
  isLoading: boolean;
  onRefresh: () => void;
}> = ({
  onBackToChat,
  activeModel,
  engineOnline,
  engineWarmedUp,
  freeDiskGB,
  isLoading,
  onRefresh,
}) => (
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
);

export const ModelsHubTabBar: React.FC<{
  activeTab: ModelsTab;
  onSelectTab: (tab: ModelsTab) => void;
  installedCount: number;
  recommendedCount: number;
  staging: StagingModelItem[];
  userRole: UserRole;
}> = ({ activeTab, onSelectTab, installedCount, recommendedCount, staging, userRole }) => (
  <div className="flex items-center p-1 bg-[#0e1017] border border-[#232736] rounded-xl overflow-x-auto gap-1">
    <button
      type="button"
      onClick={() => onSelectTab('installed')}
      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
        activeTab === 'installed'
          ? 'bg-cyber-red text-white shadow-sm shadow-cyber-red/30'
          : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
      }`}
    >
      <CheckCircle2 className="w-3.5 h-3.5" />
      <span>Instalados ({installedCount})</span>
    </button>

    <button
      type="button"
      onClick={() => onSelectTab('recommended')}
      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
        activeTab === 'recommended'
          ? 'bg-cyber-red text-white shadow-sm shadow-cyber-red/30'
          : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
      }`}
    >
      <Sparkles className="w-3.5 h-3.5" />
      <span>Recomendados ({recommendedCount})</span>
    </button>

    {userRole !== 'user' && (
      <button
        type="button"
        onClick={() => onSelectTab('explorer')}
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
      onClick={() => onSelectTab('consumption')}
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
);
