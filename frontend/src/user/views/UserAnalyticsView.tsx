/**
 * Simple Domain — Analítica y Consumo de Tokens para Usuario (/user/analytics)
 * Muestra únicamente consumo de tokens por modelo (local desde gateway o nube desde /api/user/analytics/me), nunca lista de usuarios.
 */

import React, { useEffect, useState } from 'react';
import { Activity, ArrowLeft, Cloud, Cpu } from 'lucide-react';
import { TokenConsumptionSection } from '../../components/telemetry/TokenConsumptionSection';
import { controlPlaneService } from '../../services/controlPlaneService';

interface UserAnalyticsViewProps {
  isLocalMode: boolean;
  engineOnline: boolean;
  engineWarmedUp: boolean;
  isWarmingUp: boolean;
  onWarmup?: () => void;
  onBackToChat: () => void;
}

export const UserAnalyticsView: React.FC<UserAnalyticsViewProps> = ({
  isLocalMode,
  engineOnline,
  engineWarmedUp,
  isWarmingUp,
  onWarmup,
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
    <main className="flex-1 overflow-y-auto bg-[#050508] text-gray-200 p-4 sm:p-8 font-mono">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232736] pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToChat}
              className="px-3 py-1.5 bg-[#0b0d14] hover:bg-[#141826] border border-[#232736] hover:border-cyber-red text-xs text-gray-200 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-cyber-red" />
              <span>VOLVER AL CHAT</span>
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span>Consumo de Tokens por Modelo</span>
              </h1>
              <p className="text-xs text-gray-400 font-sans">
                {isLocalMode
                  ? 'Métricas locales de este dispositivo (sin cuota ni servidor).'
                  : 'Tu consumo autenticado en la nube agrupado por modelo.'}
              </p>
            </div>
          </div>

          <span className={`px-2.5 py-1 text-[11px] border flex items-center gap-1.5 ${
            isLocalMode
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-sky-950/40 border-sky-500/40 text-sky-300'
          }`}>
            {isLocalMode ? <Cpu className="w-3.5 h-3.5" /> : <Cloud className="w-3.5 h-3.5" />}
            <span>{isLocalMode ? 'MODO LOCAL' : 'MODO NUBE'}</span>
          </span>
        </div>

        {!isLocalMode && cloudQuota && !cloudQuota.exempt && (
          <div className="p-4 border border-[#232736] bg-[#0b0d14] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-300">Cuota mensual ({cloudQuota.plan.toUpperCase()})</span>
              <span className="text-white font-bold">
                {cloudQuota.used.toLocaleString()} / {cloudQuota.limit.toLocaleString()} tokens ({cloudQuota.pctUsed}%)
              </span>
            </div>
            <div className="h-2 bg-[#171b29] overflow-hidden">
              <div
                className={`h-full transition-all ${
                  cloudQuota.pctUsed >= 100 ? 'bg-red-500' : cloudQuota.pctUsed >= 80 ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.min(100, cloudQuota.pctUsed)}%` }}
              />
            </div>
            <div className="text-[11px] text-gray-400">
              Reinicio: {new Date(cloudQuota.resetAt).toLocaleDateString()}
            </div>
          </div>
        )}

        {!isLocalMode && cloudData && (
          <section className="border border-[#232736] bg-[#0b0d14] p-4 space-y-3">
            <h2 className="text-xs uppercase tracking-wider text-gray-300 font-bold">
              Consumo por Modelo (Nube)
            </h2>
            {loadingCloud ? (
              <p className="text-xs text-gray-400">Cargando consumo…</p>
            ) : cloudData.byModel.length === 0 ? (
              <p className="text-xs text-gray-500">Aún no registras consumo en la nube.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-sans text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-white/15 text-white">
                      <th className="py-2 pr-4 font-semibold">Modelo</th>
                      <th className="py-2 pr-4 font-semibold">Peticiones</th>
                      <th className="py-2 pr-4 font-semibold">Prompt</th>
                      <th className="py-2 pr-4 font-semibold">Respuesta</th>
                      <th className="py-2 font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cloudData.byModel.map((m) => (
                      <tr key={m.modelId} className="border-b border-white/10 text-gray-300">
                        <td className="py-2 pr-4 font-mono text-[11px] text-white">{m.modelId}</td>
                        <td className="py-2 pr-4">{m.requests}</td>
                        <td className="py-2 pr-4">{m.promptTokens.toLocaleString()}</td>
                        <td className="py-2 pr-4">{m.completionTokens.toLocaleString()}</td>
                        <td className="py-2 font-semibold text-emerald-300">{m.totalTokens.toLocaleString()}</td>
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
          engineWarmedUp={engineWarmedUp}
          onWarmup={onWarmup}
          isWarmingUp={isWarmingUp}
        />
      </div>
    </main>
  );
};

export default UserAnalyticsView;
