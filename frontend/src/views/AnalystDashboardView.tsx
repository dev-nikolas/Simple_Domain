import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  Users,
  Zap,
  Clock,
  RefreshCw,
  LogOut,
  ArrowLeft,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  AnalyticsSummary,
  ControlPlaneUser,
  controlPlaneService,
} from '../services/controlPlaneService';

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

  const perUser = summary?.perUserUsage ?? [];

  return (
    <div className="min-h-screen w-full bg-[#050508] text-gray-200 font-mono flex flex-col">
      {/* Top bar (no chat offcanvas, no RELIC access) */}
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

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-[#0B0D14] border border-[#232736]">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
              <span>Velocidad Promedio</span>
              <Zap className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-tech font-bold text-white">
              {(summary?.avgTokPerSec ?? 0).toFixed(1)} <span className="text-xs text-gray-400">tok/s</span>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#0B0D14] border border-[#232736]">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
              <span>Usuarios Activos</span>
              <Users className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-tech font-bold text-white">
              {summary?.activeUsersCount ?? 0}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#0B0D14] border border-[#232736]">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
              <span>Tokens Totales</span>
              <Activity className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-2xl font-tech font-bold text-white">
              {(summary?.totalTokens ?? 0).toLocaleString()}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#0B0D14] border border-[#232736]">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
              <span>Latencia Media</span>
              <Clock className="w-4 h-4 text-cyber-red" />
            </div>
            <div className="text-2xl font-tech font-bold text-white">
              {Math.round(summary?.avgLatencyMs ?? 0)} <span className="text-xs text-gray-400">ms</span>
            </div>
          </div>
        </div>

        {/* Per-user usage table */}
        <div className="rounded-lg bg-[#0B0D14] border border-[#232736] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#232736] flex items-center justify-between">
            <h2 className="font-tech font-bold text-sm text-white uppercase tracking-wider">
              Consumo por Usuario
            </h2>
            <span className="text-[11px] text-gray-400">
              {perUser.length} cuentas registradas
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#050508] text-gray-400 uppercase text-[10px] border-b border-[#232736]">
                <tr>
                  <th className="px-4 py-3">Usuario</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Peticiones</th>
                  <th className="px-4 py-3 text-right">Prompt</th>
                  <th className="px-4 py-3 text-right">Completion</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">tok/s</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232736]">
                {perUser.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                      {isLoading ? 'Cargando métricas...' : 'Sin registros de consumo aún.'}
                    </td>
                  </tr>
                ) : (
                  perUser.map((u) => (
                    <tr key={u.userId} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="text-white font-medium">{u.name || u.userId}</div>
                        {u.email && <div className="text-[10px] text-gray-500">{u.email}</div>}
                      </td>
                      <td className="px-4 py-3">
                        {u.activeAccount ? (
                          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/30 text-emerald-300">
                            <CheckCircle2 className="w-3 h-3" /> Activa
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-red-950/60 border border-red-500/30 text-red-300">
                            <XCircle className="w-3 h-3" /> Inactiva
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-300">{u.requestsCount}</td>
                      <td className="px-4 py-3 text-right text-gray-400">
                        {u.promptTokens.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-400">
                        {u.completionTokens.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-white font-semibold">
                        {u.totalTokens.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-300">
                        {u.avgTokPerSec.toFixed(1)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AnalystDashboardView;
