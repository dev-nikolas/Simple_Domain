/**
 * Simple Domain — Analítica y Consumo de Tokens para Usuario (/user/analytics)
 * Muestra únicamente consumo de tokens por modelo y el límite asignado por el administrador.
 */

import React, { useEffect, useState } from 'react';
import { Activity, ArrowLeft, Cloud, Cpu } from 'lucide-react';
import { TokenConsumptionSection } from '../../components/telemetry/TokenConsumptionSection';
import { controlPlaneService } from '../../services/controlPlaneService';

interface UserAnalyticsViewProps {
  isLocalMode: boolean;
  engineOnline: boolean;
  onBackToChat: () => void;
}

export const UserAnalyticsView: React.FC<UserAnalyticsViewProps> = ({
  isLocalMode,
  engineOnline,
  onBackToChat,
}) => {
  const [cloudData, setCloudData] = useState<Awaited<ReturnType<typeof controlPlaneService.getMyAnalytics>> | null>(null);
  const [cloudQuota, setCloudQuota] = useState<Awaited<ReturnType<typeof controlPlaneService.getMySubscription>> | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);

  useEffect(() => {
    if (isLocalMode) return;
    setLoadingCloud(true);
    Promise.all([
      controlPlaneService.getMyAnalytics().catch(() => null),
      controlPlaneService.getMySubscription().catch(() => null),
    ])
      .then(([analytics, sub]) => {
        setCloudData(analytics);
        setCloudQuota(sub);
      })
      .finally(() => setLoadingCloud(false));
  }, [isLocalMode]);

  return (
    <main className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-4 sm:p-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={onBackToChat}
              className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-2 transition-all duration-200 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-accent-soft" />
              <span>Volver al chat</span>
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2.5">
                <Activity className="w-5 h-5 text-emerald-400" />
                <span>Consumo de Tokens por Modelo</span>
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
                {isLocalMode
                  ? 'Métricas locales de este dispositivo (sin cuota ni servidor).'
                  : 'Tu consumo de tokens agrupado por modelo y límite asignado.'}
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-medium border flex items-center gap-1.5 ${
              isLocalMode
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
            }`}
          >
            {isLocalMode ? <Cpu className="w-3.5 h-3.5" /> : <Cloud className="w-3.5 h-3.5" />}
            <span>{isLocalMode ? 'Modo Local' : 'Modo Nube'}</span>
          </span>
        </div>

        {!isLocalMode && cloudQuota && !cloudQuota.exempt && (
          <div className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="text-gray-300 font-medium">Límite de tokens asignado por el administrador</span>
              <span className="text-white font-mono font-semibold">
                {cloudQuota.used.toLocaleString()} / {cloudQuota.limit != null ? cloudQuota.limit.toLocaleString() : '∞'} tokens ({cloudQuota.pctUsed ?? 0}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-surface-elevated overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  (cloudQuota.pctUsed ?? 0) >= 100
                    ? 'bg-accent'
                    : (cloudQuota.pctUsed ?? 0) >= 80
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.min(100, cloudQuota.pctUsed ?? 0)}%` }}
              />
            </div>
            <div className="text-xs text-gray-400">
              Reinicio:{' '}
              <span className="font-mono text-gray-300">{new Date(cloudQuota.resetAt).toLocaleDateString()}</span>
            </div>
          </div>
        )}

        {!isLocalMode && cloudData && (
          <section className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-white">Consumo por Modelo</h2>
            {loadingCloud ? (
              <p className="text-xs sm:text-sm text-gray-400">Cargando consumo…</p>
            ) : cloudData.byModel.length === 0 ? (
              <p className="text-xs sm:text-sm text-gray-400">Aún no registras consumo de tokens.</p>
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
                    {cloudData.byModel.map((m) => (
                      <tr key={m.modelId} className="text-gray-300 hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 pr-4 font-mono text-xs text-white">{m.modelId}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{m.requests}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{m.promptTokens.toLocaleString()}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{m.completionTokens.toLocaleString()}</td>
                        <td className="py-3 font-mono text-xs font-semibold text-emerald-300">
                          {m.totalTokens.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <TokenConsumptionSection
          userRole="user"
          isLocalMode={isLocalMode}
          engineOnline={engineOnline}
        />
      </div>
    </main>
  );
};

export default UserAnalyticsView;
