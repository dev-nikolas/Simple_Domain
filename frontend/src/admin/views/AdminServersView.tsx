import React from 'react';
import { AlertTriangle, Plus, RefreshCw, Server, Wifi, WifiOff } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { ServerHealthGrid } from './sections/servers/ServerHealthGrid';
import { ServerTelemetryCharts } from './sections/servers/ServerTelemetryCharts';
import { InterServiceLatencyMatrix } from './sections/servers/InterServiceLatencyMatrix';
import { ServiceConsumptionBreakdown } from './sections/servers/ServiceConsumptionBreakdown';
import { ServerNodesTable } from './sections/servers/ServerNodesTable';
import { DockerContainersTable } from './sections/servers/DockerContainersTable';
import { RegisterServerModal } from './sections/servers/RegisterServerModal';
import { formatTimestampTime } from './sections/servers/serverMetricFormatters';
import { useAdminServersView, WS_BADGE_MAP } from './sections/servers/useAdminServersView';

interface AdminServersViewProps {
  onBackToChat: () => void;
}

export const AdminServersView: React.FC<AdminServersViewProps> = ({ onBackToChat }) => {
  const {
    overview,
    isLoading,
    error,
    isModalOpen,
    setIsModalOpen,
    isRegistering,
    createdToken,
    createdNodeName,
    wsState,
    lastValidSnapshotAt,
    reconnectNow,
    handleManualRefresh,
    handleRegisterServer,
    handleDeleteNode,
    closeModal,
  } = useAdminServersView();

  const nodes = overview?.nodes ?? [];
  const isStale = wsState === 'reconnecting' || wsState === 'disconnected';
  const wsBadge = WS_BADGE_MAP[wsState];
  const snapshotTimeLabel = formatTimestampTime(lastValidSnapshotAt);

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-canvas text-ink-primary font-sans p-4 sm:p-6 space-y-6">
      <div className="max-w-6xl w-full mx-auto space-y-6">
        <PageHeader
          title="Servidores & Salud"
          subtitle={
            isStale
              ? `Último snapshot válido: ${snapshotTimeLabel}`
              : `${wsState === 'connected' ? 'Stream WebSocket en tiempo real' : 'Conectando stream...'}${lastValidSnapshotAt ? ` · ${snapshotTimeLabel}` : ''}`
          }
          icon={<Server className="w-5 h-5 text-relic-muted" />}
          badge={
            <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full border font-medium ${wsBadge.className}`}>
              {isStale ? <WifiOff className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
              <span>{wsBadge.label}</span>
            </span>
          }
          onBack={onBackToChat}
          actions={
            <>
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isLoading}
                className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-line-subtle text-xs text-ink-primary font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Conectar servidor</span>
              </button>
            </>
          }
        />

        {isStale && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Conexión en tiempo real perdida — reconectando... Los datos mostrados pueden estar desactualizados
              </span>
            </div>
            <button
              type="button"
              onClick={reconnectNow}
              disabled={wsState === 'reconnecting'}
              className="px-3.5 py-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-xs font-medium transition-all duration-200 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {wsState === 'reconnecting' ? 'Reconectando...' : 'Reconectar ahora'}
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-relic-danger-subtle border border-relic-danger/40 text-xs text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        )}

        <ServerHealthGrid services={overview?.services} />
        <ServerTelemetryCharts overview={overview} />
        <InterServiceLatencyMatrix latencies={overview?.interServiceLatencies} />
        <ServiceConsumptionBreakdown breakdown={overview?.serviceBreakdown} services={overview?.services} />
        <DockerContainersTable containers={overview?.dockerContainers ?? []} />
        <ServerNodesTable nodes={nodes} isLoading={isLoading} onDeleteNode={(node) => void handleDeleteNode(node)} />
      </div>

      <RegisterServerModal
        isOpen={isModalOpen}
        isRegistering={isRegistering}
        createdToken={createdToken}
        createdNodeName={createdNodeName}
        onClose={closeModal}
        onSubmit={handleRegisterServer}
      />
    </div>
  );
};

export default AdminServersView;
