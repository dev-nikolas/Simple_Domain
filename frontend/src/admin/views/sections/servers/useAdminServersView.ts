import { useCallback, useEffect, useState } from 'react';
import { ServerNode, ServersOverviewResponse, controlPlaneService } from '../../../../services/controlPlaneService';
import { useServersWebSocket } from './useServersWebSocket';
import type { WsConnectionState } from './useServersWebSocket';
import { confirmDialog } from '../../../../components/ui/confirmDialog';

export const WS_BADGE_MAP: Record<WsConnectionState, { label: string; className: string }> = {
  connected: {
    label: 'EN VIVO',
    className: 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300',
  },
  connecting: {
    label: 'CONECTANDO',
    className: 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300',
  },
  reconnecting: {
    label: 'RECONECTANDO',
    className: 'bg-amber-950/60 border-amber-500/50 text-amber-300',
  },
  disconnected: {
    label: 'DESCONECTADO',
    className: 'bg-red-950/60 border-red-500/50 text-red-300',
  },
};

export function useAdminServersView() {
  const [overview, setOverview] = useState<ServersOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [createdNodeName, setCreatedNodeName] = useState<string | null>(null);

  const handleWsSnapshot = useCallback((snapshot: ServersOverviewResponse) => {
    setOverview(snapshot);
    setError(null);
    setIsLoading(false);
  }, []);

  const { wsState, lastValidSnapshotAt, reconnectNow, markSnapshotValid } = useServersWebSocket({
    onSnapshot: handleWsSnapshot,
    onError: setError,
  });

  useEffect(() => {
    if (wsState === 'reconnecting' || wsState === 'disconnected') {
      setIsLoading(false);
    }
  }, [wsState]);

  const loadServers = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoading(true);
      try {
        const data = await controlPlaneService.getAdminServers();
        setOverview(data);
        setError(null);
        markSnapshotValid(data.timestamp);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al cargar estado de servidores');
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [markSnapshotValid]
  );

  const handleManualRefresh = () => {
    void loadServers(false);
    if (wsState !== 'connected') reconnectNow();
  };

  const handleRegisterServer = async (payload: { name: string; host: string; port?: number; role: string }) => {
    setIsRegistering(true);
    setError(null);
    try {
      const created = await controlPlaneService.registerAdminServer(payload);
      setCreatedToken(created.nodeToken ?? null);
      setCreatedNodeName(created.name);
      await loadServers(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el servidor');
    } finally {
      setIsRegistering(false);
    }
  };

  const handleDeleteNode = async (node: ServerNode) => {
    const confirmed = await confirmDialog({
      title: 'Eliminar nodo',
      message: `¿Desconectar y eliminar el nodo "${node.name}"?`,
      confirmLabel: 'Eliminar',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await controlPlaneService.deleteAdminServer(node.id);
      await loadServers(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el nodo');
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCreatedToken(null);
    setCreatedNodeName(null);
  };

  return {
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
  };
}
