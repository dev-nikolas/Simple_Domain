import React, { useEffect, useState, useCallback } from 'react';
import { Activity, RefreshCw, LogOut, ArrowLeft } from 'lucide-react';
import {
  AnalyticsSummary,
  ControlPlaneUser,
  controlPlaneService,
} from '../../services/controlPlaneService';
import {
  AnalystKpiCards,
  AnalystUserUsageTable,
} from './sections/AnalystMetricsSections';

interface AnalystDashboardViewProps {
  currentUser: ControlPlaneUser;
  onLogout: () => void;
  onBackToChat?: () => void;
}

export const AnalystDashboardView: React.FC<AnalystDashboardViewProps> = ({
  currentUser,
  onLogout,
  onBackToChat,
}) => {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await controlPlaneService.getAnalyticsSummary();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la analítica');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <div className="min-h-screen w-full bg-[#050508] text-gray-200 font-mono flex flex-col">
      <header className="border-b border-[#232736] bg-[#0B0D14] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {onBackToChat && (
            <button
              onClick={onBackToChat}
              className="p-1.5 rounded border border-[#232736] text-gray-400 hover:text-white hover:border-gray-500 transition-colors"
              title="Volver al chat"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="font-tech font-bold text-base text-white uppercase tracking-wider flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>Panel de Analítica</span>
            </h1>
            <p className="text-[11px] text-gray-400">
              {currentUser.name} ({currentUser.email}) · Rol: {currentUser.role}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => void loadSummary()}
            disabled={isLoading}
            className="px-3 py-1.5 rounded border border-[#232736] hover:border-gray-500 text-xs text-gray-300 flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <button
            onClick={onLogout}
            className="px-3 py-1.5 rounded bg-red-950/50 border border-red-500/40 hover:bg-red-900/60 text-xs text-red-200 flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
        {error && (
          <div className="p-3 rounded bg-red-950/40 border border-red-500/40 text-xs text-red-300">
            {error}
          </div>
        )}

        <AnalystKpiCards summary={summary} />
        <AnalystUserUsageTable summary={summary} isLoading={isLoading} />
      </main>
    </div>
  );
};

export default AnalystDashboardView;
