/**
 * Simple Domain — Barra Superior RELIC (TopBar - Material 3 Dark)
 * Muestra estado del modelo activo, sesión actual y estado de conexión del gateway.
 */

import React from 'react';
import { AlertCircle, ArrowLeft, Menu, RefreshCw, Loader2, Cpu, MessageSquare } from 'lucide-react';
import { ModelJobSnapshot } from '../../types/models';
import { ModelFamilyLogo } from '../models/ModelFamilyLogo';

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
    <header className="w-full h-14 bg-relic-bg/90 backdrop-blur-md border-b border-relic-border px-3 sm:px-6 flex items-center justify-between relative z-20 select-none font-sans">
      <div className="flex items-center gap-2.5 min-w-0">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border text-relic-text hover:text-relic-text transition-colors cursor-pointer shrink-0"
            aria-label="Abrir menú"
            title="Abrir menú"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenModels}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-control bg-relic-surface-1 hover:bg-relic-surface-hover border border-relic-border hover:border-relic-border-strong text-xs text-relic-text transition-colors cursor-pointer shrink-0"
          title="Modelo activo (clic para abrir Modelos de IA)"
        >
          {activeModelName ? (
            <ModelFamilyLogo modelIdOrName={activeModelName} size={22} padding={0} className="border-0" />
          ) : (
            <Cpu className="w-3.5 h-3.5 text-relic-muted shrink-0" />
          )}
          <span className="truncate max-w-[160px] sm:max-w-[240px] font-medium text-relic-text">
            {activeModelName || 'Sin modelo activo'}
          </span>
          {showWarmupStatus && activeModelName && isWarmingUp && (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-badge bg-relic-warn-subtle text-relic-warn animate-pulse">
              Precargando
            </span>
          )}
        </button>

        {activeSessionTitle ? (
          <button
            type="button"
            onClick={onBackToActiveChat}
            className="hidden md:flex items-center gap-1.5 text-xs text-relic-muted hover:text-relic-text truncate max-w-[280px] pl-3 border-l border-relic-border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent rounded-control py-1 transition-colors"
            title="Volver a esta conversación"
          >
            {showBackToChat && <ArrowLeft className="w-3.5 h-3.5 text-relic-muted shrink-0" />}
            <MessageSquare className="w-3.5 h-3.5 text-relic-muted shrink-0" />
            <span className="truncate font-medium">{activeSessionTitle}</span>
          </button>
        ) : showBackToChat && onBackToActiveChat ? (
          <button
            type="button"
            onClick={onBackToActiveChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-relic-surface-1 hover:bg-relic-surface-hover border border-relic-border text-xs text-relic-text transition-colors cursor-pointer shrink-0"
            title="Volver al chat"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-relic-muted shrink-0" />
            <span>Chat</span>
          </button>
        ) : null}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {showJobPill && isJobRunning && (
          <button
            type="button"
            onClick={onOpenModels}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border text-xs font-medium text-relic-text transition-colors cursor-pointer max-w-[240px]"
            title="Ver progreso en Modelos de IA"
          >
            <Loader2 className="w-3.5 h-3.5 text-relic-muted animate-spin shrink-0" />
            <span className="truncate">{jobLabel}</span>
          </button>
        )}

        {isGatewayOffline ? (
          <button
            type="button"
            onClick={onRetryConnection}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-relic-danger-subtle hover:bg-relic-surface-hover border border-relic-danger/40 text-relic-danger text-xs font-medium transition-colors cursor-pointer"
            title="Servidor desconectado. Clic para reintentar"
          >
            <AlertCircle className="w-3.5 h-3.5 text-relic-danger shrink-0" />
            <span>Sin conexión</span>
            <RefreshCw className="w-3 h-3 text-relic-danger shrink-0" />
          </button>
        ) : (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-badge bg-relic-ok-subtle border border-transparent text-xs font-medium text-relic-ok">
            <span className="w-1.5 h-1.5 rounded-full bg-relic-ok animate-pulse shrink-0" />
            <span>En línea</span>
          </div>
        )}
      </div>
    </header>
  );
};

export default TopBar;
