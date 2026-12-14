import React from 'react';
import { Activity, CheckCircle2, Clock, Users, XCircle, Zap } from 'lucide-react';
import { AnalyticsSummary } from '../../../services/controlPlaneService';
import { UsageByOriginCard } from '../../../components/analytics/UsageByOriginCard';

export const AnalystKpiCards: React.FC<{ summary: AnalyticsSummary | null }> = ({ summary }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    <div className="p-5 rounded-2xl bg-surface border border-white/10 transition-all duration-200 hover:border-white/20 hover:bg-surface-raised">
      <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
        <span className="font-medium">Velocidad Promedio</span>
        <Zap className="w-4 h-4 text-amber-400" />
      </div>
      <div className="text-2xl font-mono font-semibold text-white">
        {(summary?.avgTokPerSec ?? 0).toFixed(1)} <span className="text-xs font-sans text-gray-400">tok/s</span>
      </div>
    </div>

    <div className="p-5 rounded-2xl bg-surface border border-white/10 transition-all duration-200 hover:border-white/20 hover:bg-surface-raised">
      <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
        <span className="font-medium">Usuarios Activos</span>
        <Users className="w-4 h-4 text-emerald-400" />
      </div>
      <div className="text-2xl font-mono font-semibold text-white">{summary?.activeUsersCount ?? 0}</div>
    </div>

    <div className="p-5 rounded-2xl bg-surface border border-white/10 transition-all duration-200 hover:border-white/20 hover:bg-surface-raised">
      <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
        <span className="font-medium">Tokens Totales</span>
        <Activity className="w-4 h-4 text-cyan-400" />
      </div>
      <div className="text-2xl font-mono font-semibold text-white">
        {(summary?.totalTokens ?? 0).toLocaleString()}
      </div>
    </div>

    <div className="p-5 rounded-2xl bg-surface border border-white/10 transition-all duration-200 hover:border-white/20 hover:bg-surface-raised">
      <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
        <span className="font-medium">Latencia Media</span>
        <Clock className="w-4 h-4 text-accent-soft" />
      </div>
      <div className="text-2xl font-mono font-semibold text-white">
        {Math.round(summary?.avgLatencyMs ?? 0)} <span className="text-xs font-sans text-gray-400">ms</span>
      </div>
    </div>
  </div>
);

export const AnalystUserUsageTable: React.FC<{
  summary: AnalyticsSummary | null;
  isLoading: boolean;
}> = ({ summary, isLoading }) => {
  const perUser = summary?.perUser ?? [];

  return (
    <div className="rounded-2xl bg-surface border border-white/10 overflow-hidden transition-all duration-200">
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
        <h2 className="font-semibold text-sm text-white tracking-tight">
          Consumo por Usuario
        </h2>
        <span className="text-xs text-gray-400">{perUser.length} cuentas registradas</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-canvas text-gray-400 uppercase text-[10px] tracking-wider border-b border-white/10">
            <tr>
              <th className="px-5 py-3 font-medium">Usuario</th>
              <th className="px-5 py-3 font-medium">Estado</th>
              <th className="px-5 py-3 font-medium text-right">Peticiones</th>
              <th className="px-5 py-3 font-medium text-right">Prompt</th>
              <th className="px-5 py-3 font-medium text-right">Completion</th>
              <th className="px-5 py-3 font-medium text-right">Total</th>
              <th className="px-5 py-3 font-medium text-right">tok/s</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {perUser.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-gray-500">
                  {isLoading ? 'Cargando métricas...' : 'Sin registros de consumo aún.'}
                </td>
              </tr>
            ) : (
              perUser.map((u) => (
                <tr key={u.userId} className="hover:bg-surface-raised transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="text-white font-medium">{u.name || u.userId}</div>
                    {u.email && <div className="text-[11px] font-mono text-gray-500">{u.email}</div>}
                  </td>
                  <td className="px-5 py-3.5">
                    {u.activeAccount ? (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-medium">
                        <CheckCircle2 className="w-3 h-3" /> Activa
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-accent-muted/15 border border-accent/40 text-danger-soft font-medium">
                        <XCircle className="w-3 h-3" /> Inactiva
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-gray-300">{u.totalRequests}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-gray-400">
                    {u.promptTokens.toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-gray-400">
                    {u.completionTokens.toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-white font-semibold">
                    {u.totalTokens.toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-amber-300">
                    {u.avgTokPerSec.toFixed(1)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="p-4 border-t border-white/10">
        <UsageByOriginCard
          byOrigin={(summary as unknown as { byOrigin?: never[] } | null)?.byOrigin}
          byProvider={(summary as unknown as { byProvider?: never[] } | null)?.byProvider}
        />
      </div>
    </div>
  );
};
