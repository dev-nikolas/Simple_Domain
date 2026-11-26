/**
 * Simple Domain — Barra Superior RELIC (TopBar)
 * Limpia sin botón obsoleto de cartucho; usa /relic_mark.svg de public/.
 */

import React from 'react';
import { Menu, AlertCircle, RefreshCw, Loader2 } from 'lucide-react';
import { ModelJobSnapshot } from '../types/models';

interface TopBarProps {
  onToggleSidebar: () => void;
  onLogoClick?: () => void;
  isGatewayOffline?: boolean;
  onRetryConnection?: () => void;
  activeSessionTitle?: string | null;
  activeModelName?: string | null;
  activeJob?: ModelJobSnapshot | null;
  showJobPill?: boolean;
  onOpenModels?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onToggleSidebar,
  onLogoClick,
  isGatewayOffline = false,
  onRetryConnection,
  activeSessionTitle,
  activeModelName,
  activeJob = null,
  showJobPill = false,
  onOpenModels,
}) => {
  const isJobRunning = activeJob?.status === 'running';
  const jobLabel = activeJob?.type === 'download'
    ? `Descargando ${activeJob.meta?.stagingId || 'modelo'} · ${activeJob.pct ?? 0}%`
    : `Convirtiendo ${activeJob?.meta?.stagingId || 'modelo'} · ${activeJob?.pct ?? 0}%`;

  return (
    <header className="w-full h-14 bg-[#050508] border-b border-[#232736] px-3 sm:px-5 flex items-center justify-between relative z-40 backdrop-blur-xl">
      <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
        <button
          onClick={onToggleSidebar}
          className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center bg-[#101117] hover:bg-[#1a1b24] border border-[#2b2f42] hover:border-cyber-red text-gray-300 hover:text-white rounded-lg transition-colors cursor-pointer shrink-0 active:scale-95"
          title="Abrir panel lateral (Sesiones, Models y Memoria)"
          aria-label="Abrir panel lateral"
        >
          <Menu className="w-4 h-4 text-cyber-red" />
        </button>

        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center space-x-2 shrink-0 cursor-pointer hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red rounded-md px-1"
          title="Ir a nuevo chat (/new)"
        >
          <img
            src="/relic_mark.svg"
            alt="RELIC"
            className="w-6 h-6 hover:drop-shadow-[0_0_8px_rgba(255,31,61,0.6)] transition-all"
          />
          <span className="font-tech font-black text-base tracking-widest text-white hidden xs:inline">
            RELIC
          </span>
        </button>

        {activeModelName && (
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-[#101117] border border-[#232736] text-[11px] font-mono text-gray-300 truncate max-w-[200px]">
            {activeModelName}
          </span>
        )}

        {activeSessionTitle && (
          <div className="hidden xl:flex items-center text-xs font-mono text-gray-400 truncate max-w-[240px] pl-3 border-l border-gray-800">
            <span className="truncate">{activeSessionTitle}</span>
          </div>
        )}
      </div>

      <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
        {showJobPill && isJobRunning && (
          <button
            type="button"
            onClick={onOpenModels}
            className="flex items-center space-x-1.5 px-2.5 py-1 bg-cyber-red/15 hover:bg-cyber-red/30 border border-cyber-red/60 text-white rounded-full text-[11px] font-mono font-bold transition-colors cursor-pointer max-w-[240px]"
            title="Ver progreso en Modelos"
          >
            <Loader2 className="w-3 h-3 text-cyber-red animate-spin shrink-0" />
            <span className="truncate">{jobLabel}</span>
          </button>
        )}
        {isGatewayOffline ? (
          <button
            onClick={onRetryConnection}
            className="flex items-center space-x-1.5 px-2.5 py-1 bg-red-950/80 hover:bg-red-900/90 border border-cyber-red text-red-200 rounded-full text-xs font-mono font-bold transition-all cursor-pointer animate-pulse"
            title="Gateway desconectado. Clic para reintentar"
          >
            <AlertCircle className="w-3.5 h-3.5 text-cyber-red shrink-0" />
            <span className="hidden sm:inline">OFFLINE</span>
            <RefreshCw className="w-3 h-3 text-red-300 shrink-0" />
          </button>
        ) : (
          <div className="hidden xs:flex items-center space-x-1.5 px-2 py-0.5 bg-[#0e1017] border border-[#232736] rounded-full text-[11px] font-mono text-gray-400">
            <span className="w-1.5 h-1.5 rounded-full bg-cyber-red animate-ping" />
            <span className="font-bold text-gray-300">LOCAL</span>
          </div>
        )}
      </div>
    </header>
  );
};

export default TopBar;
