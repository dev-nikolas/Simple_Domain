import React from 'react';

interface QuotaProps {
  used: number;
  limit: number | null;
  pctUsed: number | null;
  resetAt: string;
}

export const CloudQuotaCard: React.FC<QuotaProps> = ({ used, limit, pctUsed, resetAt }) => {
  const pct = pctUsed ?? 0;
  const barClass = pct >= 100 ? 'bg-relic-accent' : pct >= 80 ? 'bg-amber-400' : 'bg-emerald-400';
  return (
    <div className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <span className="text-gray-300 font-medium">Límite de tokens asignado por el administrador</span>
        <span className="text-white font-mono font-semibold">{used.toLocaleString()} / {limit != null ? limit.toLocaleString() : '∞'} tokens ({pct}%)</span>
      </div>
      <div className="h-2.5 rounded-full bg-surface-elevated overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${barClass}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <div className="text-xs text-gray-400">Reinicio: <span className="font-mono text-gray-300">{new Date(resetAt).toLocaleDateString()}</span></div>
    </div>
  );
};

type ModelRow = { modelId: string; requests: number; promptTokens: number; completionTokens: number; totalTokens: number };

export const CloudUsageTable: React.FC<{ loading: boolean; rows: ModelRow[] }> = ({ loading, rows }) => (
  <section className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-5 sm:p-6 space-y-4">
    <h2 className="text-sm font-semibold text-white">Consumo por Modelo</h2>
    {loading ? (
      <p className="text-xs sm:text-sm text-gray-400">Cargando consumo…</p>
    ) : rows.length === 0 ? (
      <div className="py-2 space-y-1">
        <p className="text-sm font-medium text-gray-200">Aún no registras consumo de tokens</p>
        <p className="text-xs sm:text-sm text-gray-400">Cuando uses modelos en la nube, aquí verás el desglose por modelo.</p>
      </div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm tabular-nums">
          <thead>
            <tr className="border-b border-white/10 text-gray-400">
              <th className="py-2.5 pr-4 font-medium">Modelo</th>
              <th className="py-2.5 pr-4 font-medium">Peticiones</th>
              <th className="py-2.5 pr-4 font-medium">Prompt</th>
              <th className="py-2.5 pr-4 font-medium">Respuesta</th>
              <th className="py-2.5 font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.map((m) => (
              <tr key={m.modelId} className="text-gray-300 hover:bg-white/[0.02] transition-colors">
                <td className="py-3 pr-4 font-mono text-xs text-white">{m.modelId}</td>
                <td className="py-3 pr-4 font-mono text-xs">{m.requests}</td>
                <td className="py-3 pr-4 font-mono text-xs">{m.promptTokens.toLocaleString()}</td>
                <td className="py-3 pr-4 font-mono text-xs">{m.completionTokens.toLocaleString()}</td>
                <td className="py-3 font-mono text-xs font-semibold text-emerald-300">{m.totalTokens.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);
