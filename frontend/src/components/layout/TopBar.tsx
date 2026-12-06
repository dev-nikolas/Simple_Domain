/**
 * Simple Domain — Barra Superior RELIC (TopBar - Angular Cyberpunk HUD)
 * Sin botón duplicado de menú ni logo duplicado en desktop; muestra telemetría del motor, sesión activa y estado LOCAL // ONLINE.
 */

import React from 'react';
import { AlertCircle, ArrowLeft, Menu, RefreshCw, Loader2, Cpu, Terminal } from 'lucide-react';
import { ModelJobSnapshot } from '../../types/models';
import { UiModeToggle } from '../chat/UiModeToggle';

interface TopBarProps {
  onToggleSidebar?: () => void;
  onLogoClick?: () => void;
  isGatewayOffline?: boolean;
  onRetryConnection?: () => void;
  activeSessionTitle?: string | null;
  onBackToActiveChat?: () => void;
  showBackToChat?: boolean;
  activeModelName?: string | null;
  engineWarmedUp?: boolean;
  isWarmingUp?: boolean;
  showWarmupStatus?: boolean;
  activeJob?: ModelJobSnapshot | null;
  showJobPill?: boolean;
  onOpenModels?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onToggleSidebar,
  isGatewayOffline = false,
  onRetryConnection,
  activeSessionTitle,
  onBackToActiveChat,
  showBackToChat = false,
  activeModelName,
  engineWarmedUp = true,
  isWarmingUp = false,
  showWarmupStatus = true,
  activeJob = null,
  showJobPill = false,
  onOpenModels,
}) => {
  const isJobRunning = activeJob?.status === 'running';
  const jobLabel = activeJob?.type === 'download'
    ? `DL // ${activeJob.meta?.stagingId || 'MODEL'} · ${activeJob.pct ?? 0}%`
    : `CONV // ${activeJob?.meta?.stagingId || 'MODEL'} · ${activeJob?.pct ?? 0}%`;

  return (
    <header className="w-full h-12 bg-[#050508] border-b border-[#232736] px-3 sm:px-5 flex items-center justify-between relative z-20 select-none font-mono">
      <div className="flex items-center gap-2.5 min-w-0">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-[#232736] hover:border-cyber-red text-gray-300 hover:text-white transition-colors cursor-pointer cut-corner-xs shrink-0"
            aria-label="Abrir menú"
            title="Abrir menú"
          >
            <Menu className="w-4 h-4 text-cyber-red" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenModels}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#0b0d14] hover:bg-[#121521] border border-[#232736] hover:border-cyber-red text-[11px] font-mono text-gray-200 transition-colors cursor-pointer cut-corner-xs shrink-0"
          title="Cartucho de modelo activo (clic para abrir Hub de Modelos)"
        >
          <Cpu className="w-3.5 h-3.5 text-cyber-red shrink-0" />
          <span className="text-[10px] font-tech uppercase tracking-wider text-cyber-red">ENGINE:</span>
          <span className="truncate max-w-[180px] sm:max-w-[240px] font-semibold text-gray-100">
            {activeModelName || 'SIN MODELO ACTIVO'}
          </span>
          {showWarmupStatus && activeModelName && (
            <span
              className={`ml-1 text-[9px] px-1.5 py-0.5 rounded ${
                isWarmingUp
                  ? 'bg-amber-950/60 text-amber-300 animate-pulse'
                  : engineWarmedUp
                  ? 'bg-emerald-950/60 text-emerald-300'
                  : 'bg-amber-950/60 text-amber-300'
              }`}
            >
              {isWarmingUp ? 'CALENTANDO' : engineWarmedUp ? 'LISTO' : 'EN ESPERA'}
            </span>
          )}
        </button>

        {activeSessionTitle ? (
          <button
            type="button"
            onClick={onBackToActiveChat}
            className="hidden md:flex items-center gap-1.5 text-xs font-mono text-gray-300 hover:text-white truncate max-w-[300px] pl-2.5 border-l border-[#232736] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red rounded-xs"
            title="Volver a esta conversación"
          >
            {showBackToChat && <ArrowLeft className="w-3.5 h-3.5 text-cyber-red shrink-0" />}
            <Terminal className="w-3.5 h-3.5 text-cyber-red/80 shrink-0" />
            <span className="truncate">{activeSessionTitle}</span>
          </button>
        ) : showBackToChat && onBackToActiveChat ? (
          <button
            type="button"
            onClick={onBackToActiveChat}
            className="inline-flex items-center gap-1 px-2 py-1 bg-[#0b0d14] hover:bg-[#121521] border border-[#232736] hover:border-cyber-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red text-[11px] text-gray-200 transition-colors cursor-pointer cut-corner-xs shrink-0"
            title="Volver al chat"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-cyber-red shrink-0" />
            <span>Chat</span>
          </button>
        ) : null}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <UiModeToggle compact className="hidden sm:inline-flex" />
        {showJobPill && isJobRunning && (
          <button
            type="button"
            onClick={onOpenModels}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-cyber-red/15 hover:bg-cyber-red/25 border border-cyber-red text-white cut-corner-xs text-[11px] font-mono font-bold transition-colors cursor-pointer max-w-[240px]"
            title="Ver progreso en Hub de Modelos"
          >
            <Loader2 className="w-3 h-3 text-cyber-red animate-spin shrink-0" />
            <span className="truncate">{jobLabel}</span>
          </button>
        )}

        {isGatewayOffline ? (
          <button
            type="button"
            onClick={onRetryConnection}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-red-950/80 hover:bg-red-900/90 border border-cyber-red text-red-200 cut-corner-xs text-[11px] font-mono font-bold transition-all cursor-pointer"
            title="Gateway desconectado. Clic para reintentar"
          >
            <AlertCircle className="w-3.5 h-3.5 text-cyber-red shrink-0" />
            <span>LOCAL // OFFLINE</span>
            <RefreshCw className="w-3 h-3 text-red-300 shrink-0" />
          </button>
        ) : (
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-950/30 border border-emerald-500/35 cut-corner-xs text-[11px] font-mono text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="font-tech tracking-wider text-[10px]">
              LOCAL <span className="text-emerald-500/80">//</span> ONLINE
            </span>
          </div>
        )}
      </div>
    </header>
  );
};

export default TopBar;
