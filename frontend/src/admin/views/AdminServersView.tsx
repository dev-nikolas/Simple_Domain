import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Plus, RefreshCw, Server } from 'lucide-react';
import { ServerNode, ServersOverviewResponse, controlPlaneService } from '../../services/controlPlaneService';
import { ServerHealthGrid } from './sections/servers/ServerHealthGrid';
import { InterServiceLatencyMatrix } from './sections/servers/InterServiceLatencyMatrix';
import { ServiceConsumptionBreakdown } from './sections/servers/ServiceConsumptionBreakdown';
import { ServerNodesTable } from './sections/servers/ServerNodesTable';
import { RegisterServerModal } from './sections/servers/RegisterServerModal';

interface AdminServersViewProps {
  onBackToChat: () => void;
}

export const AdminServersView: React.FC<AdminServersViewProps> = ({ onBackToChat }) => {
  const [overview, setOverview] = useState<ServersOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [createdNodeName, setCreatedNodeName] = useState<string | null>(null);

  const loadServers = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const data = await controlPlaneService.getAdminServers();
      setOverview(data);
      setError(null);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar estado de servidores');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServers(false);
    const intervalId = window.setInterval(() => {
      void loadServers(true);
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [loadServers]);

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
    if (!window.confirm(`¿Desconectar y eliminar el nodo "${node.name}"?`)) return;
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

  const nodes = overview?.nodes ?? [];

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-[#050508] text-gray-200 font-mono p-6 space-y-6">
      <div className="max-w-6xl w-full mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToChat}
              className="p-2 rounded border border-[#232736] text-gray-400 hover:text-white hover:border-gray-500 transition-colors cursor-pointer"
              title="Volver al chat"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-tech font-bold text-lg text-white uppercase tracking-wider flex items-center gap-2">
                <Server className="w-5 h-5 text-cyber-red" />
                <span>Servidores &amp; Salud de Infraestructura</span>
              </h1>
              <p className="text-xs text-gray-400">
                Monitoreo en tiempo real (auto-refresco 5s)
                {lastUpdated ? ` · Última lectura: ${lastUpdated}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadServers(false)}
              disabled={isLoading}
              className="px-3 py-1.5 rounded border border-[#232736] hover:border-gray-500 text-xs text-gray-300 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="px-3.5 py-1.5 rounded bg-cyber-red hover:bg-red-600 text-white text-xs font-tech uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Conectar nuevo servidor</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded bg-red-950/40 border border-red-500/40 text-xs text-red-300">{error}</div>
        )}

        <ServerHealthGrid services={overview?.services} />
        <InterServiceLatencyMatrix latencies={overview?.interServiceLatencies} />
        <ServiceConsumptionBreakdown breakdown={overview?.serviceBreakdown} />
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
