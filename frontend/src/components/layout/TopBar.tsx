/**
 * Simple Domain — Barra Superior RELIC (TopBar - Material 3 Dark)
 * Muestra estado del modelo activo, sesión actual y estado de conexión del gateway.
 */

import React from 'react';
import { AlertCircle, ArrowLeft, Menu, RefreshCw, Loader2, Cpu, MessageSquare } from 'lucide-react';
import { ModelJobSnapshot } from '../../types/models';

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
    ? `Descargando ${activeJob.meta?.stagingId || 'modelo'} · ${activeJob.pct ?? 0}%`
    : `Convirtiendo ${activeJob?.meta?.stagingId || 'modelo'} · ${activeJob?.pct ?? 0}%`;

  return (
    <header className="w-full h-14 bg-canvas/90 backdrop-blur-md border-b border-white/10 px-3 sm:px-5 flex items-center justify-between relative z-20 select-none font-sans">
      <div className="flex items-center gap-2.5 min-w-0">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label="Abrir menú"
            title="Abrir menú"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenModels}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-alt2 hover:bg-surface-hover border border-white/10 hover:border-white/20 text-xs text-gray-200 transition-colors cursor-pointer shrink-0"
          title="Modelo activo (clic para abrir Hub de Modelos)"
        >
          <Cpu className="w-3.5 h-3.5 text-accent-hover shrink-0" />
          <span className="truncate max-w-[160px] sm:max-w-[240px] font-medium text-ink-primary">
            {activeModelName || 'Sin modelo activo'}
          </span>
          {showWarmupStatus && activeModelName && (
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full ${
                isWarmingUp
                  ? 'bg-amber-500/15 text-amber-300 animate-pulse'
                  : engineWarmedUp
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isWarmingUp ? 'bg-amber-400' : engineWarmedUp ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {isWarmingUp ? 'Calentando' : engineWarmedUp ? 'Listo' : 'En espera'}
            </span>
          )}
        </button>

        {activeSessionTitle ? (
          <button
            type="button"
            onClick={onBackToActiveChat}
            className="hidden md:flex items-center gap-1.5 text-xs text-gray-400 hover:text-white truncate max-w-[280px] pl-3 border-l border-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg py-1 transition-colors"
            title="Volver a esta conversación"
          >
            {showBackToChat && <ArrowLeft className="w-3.5 h-3.5 text-accent-hover shrink-0" />}
            <MessageSquare className="w-3.5 h-3.5 text-gray-500 shrink-0" />
            <span className="truncate font-medium">{activeSessionTitle}</span>
          </button>
        ) : showBackToChat && onBackToActiveChat ? (
          <button
            type="button"
            onClick={onBackToActiveChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-alt2 hover:bg-surface-hover border border-white/10 text-xs text-gray-200 transition-colors cursor-pointer shrink-0"
            title="Volver al chat"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-accent-hover shrink-0" />
            <span>Chat</span>
          </button>
        ) : null}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {showJobPill && isJobRunning && (
          <button
            type="button"
            onClick={onOpenModels}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent-muted/20 hover:bg-accent-muted/30 border border-accent/40 text-xs font-medium text-white transition-colors cursor-pointer max-w-[240px]"
            title="Ver progreso en Hub de Modelos"
          >
            <Loader2 className="w-3.5 h-3.5 text-accent-hover animate-spin shrink-0" />
            <span className="truncate">{jobLabel}</span>
          </button>
        )}

        {isGatewayOffline ? (
          <button
            type="button"
            onClick={onRetryConnection}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-950/60 hover:bg-red-900/70 border border-accent/50 text-red-200 text-xs font-medium transition-colors cursor-pointer"
            title="Gateway desconectado. Clic para reintentar"
          >
            <AlertCircle className="w-3.5 h-3.5 text-accent-hover shrink-0" />
            <span>Sin conexión</span>
            <RefreshCw className="w-3 h-3 text-red-300 shrink-0" />
          </button>
        ) : (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs font-medium text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span>En línea</span>
          </div>
        )}
      </div>
    </header>
  );
};

export default TopBar;
