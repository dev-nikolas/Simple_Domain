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
    <div className="min-h-screen w-full bg-[#0d0e11] text-gray-200 font-sans flex flex-col">
      <header className="border-b border-white/10 bg-[#14161c] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {onBackToChat && (
            <button
              onClick={onBackToChat}
              className="p-2 rounded-full bg-[#1a1d24] hover:bg-[#222630] border border-white/10 text-gray-300 hover:text-white transition-all duration-200 cursor-pointer"
              title="Volver al chat"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="font-semibold text-base text-white tracking-tight flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#e05264]" />
              <span>Panel de Analítica</span>
            </h1>
            <p className="text-xs text-gray-400">
              {currentUser.name} (<span className="font-mono">{currentUser.email}</span>) · Rol: {currentUser.role}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => void loadSummary()}
            disabled={isLoading}
            className="px-4 py-2 rounded-full bg-[#1a1d24] hover:bg-[#222630] border border-white/10 text-xs text-gray-200 font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <button
            onClick={onLogout}
            className="px-4 py-2 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-xs text-white font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
        {error && (
          <div className="p-3.5 rounded-2xl bg-[#9e2a3b]/15 border border-[#b83244]/40 text-xs text-[#f28b99]">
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
