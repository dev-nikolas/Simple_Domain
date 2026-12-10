import React from 'react';
import {
  CheckCircle2,
  Cpu,
  FolderSearch,
  HardDrive,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { InstalledRelicModel, StagingModelItem } from '../../../types/models';
import { UserRole } from '../../../services/controlPlaneService';

export type ModelsTab = 'installed' | 'recommended' | 'explorer';

export const ModelsHubHeader: React.FC<{
  onBackToChat: () => void;
  activeModel: InstalledRelicModel | null;
  engineOnline: boolean;
  engineWarmedUp: boolean;
  freeDiskGB: number | null;
  isLoading: boolean;
  onRefresh: () => void;
}> = ({
  onBackToChat: _onBackToChat,
  activeModel,
  engineOnline,
  engineWarmedUp,
  freeDiskGB,
  isLoading,
  onRefresh,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="p-2 bg-accent-muted/15 border border-accent/30 rounded-xl shrink-0">
          <Cpu className="w-4 h-4 sm:w-5 sm:h-5 text-accent-soft" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base sm:text-xl font-semibold text-white tracking-tight truncate">
            Configuración de Modelos
          </h1>
          <p className="text-xs text-gray-400 truncate">
            Activo:{' '}
            <strong className="text-gray-200 font-mono">
              {activeModel ? activeModel.displayName : 'Ninguno'}
            </strong>{' '}
            ·{' '}
            <span className={engineOnline ? (engineWarmedUp ? 'text-emerald-400 font-medium' : 'text-amber-300 font-medium') : 'text-gray-400'}>
              {engineOnline ? (engineWarmedUp ? 'Listo' : 'Calentando…') : 'En espera'}
            </span>
          </p>
        </div>
      </div>
    </div>

    <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0">
      {freeDiskGB !== null && (
        <div className="px-3 py-1.5 rounded-full bg-surface border border-white/10 text-xs font-mono text-gray-300 flex items-center gap-1.5">
          <HardDrive className="w-3.5 h-3.5 text-accent-soft" />
          <span>{freeDiskGB} GB libres</span>
        </div>
      )}
      <button
        type="button"
        onClick={onRefresh}
        disabled={isLoading}
        className="px-4 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-95"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-accent-soft' : ''}`} />
        <span>Escanear</span>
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
  <div className="flex items-center p-1.5 bg-surface border border-white/10 rounded-full overflow-x-auto gap-1 w-fit max-w-full">
    <button
      type="button"
      onClick={() => onSelectTab('installed')}
      className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-200 whitespace-nowrap cursor-pointer ${
        activeTab === 'installed'
          ? 'bg-accent-muted text-white'
          : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
      }`}
    >
      <CheckCircle2 className="w-3.5 h-3.5" />
      <span>
        {userRole === 'user' ? `En este dispositivo (${installedCount})` : `Instalados en servidor (${installedCount})`}
      </span>
    </button>

    <button
      type="button"
      onClick={() => onSelectTab('recommended')}
      className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-200 whitespace-nowrap cursor-pointer ${
        activeTab === 'recommended'
          ? 'bg-accent-muted text-white'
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
        className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-200 whitespace-nowrap cursor-pointer ${
          activeTab === 'explorer'
            ? 'bg-accent-muted text-white'
            : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
        }`}
      >
        <FolderSearch className="w-3.5 h-3.5" />
        <span>Explorador &amp; Conversión</span>
        {staging.length > 0 && (
          <span className="px-1.5 py-0.5 bg-white/20 text-white rounded-full font-mono text-[10px]">
            {staging.length}
          </span>
        )}
      </button>
    )}
  </div>
);
