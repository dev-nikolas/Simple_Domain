/**
 * Simple Domain — Analítica y Consumo de Tokens para Usuario (/user/analytics)
 * Muestra únicamente consumo de tokens por modelo y el límite asignado por el administrador.
 */

import React, { useEffect, useState } from 'react';
import { Activity, ArrowLeft, Cloud, Cpu } from 'lucide-react';
import { TokenConsumptionSection } from '../../components/telemetry/TokenConsumptionSection';
import { UsageByOriginCard } from '../../components/analytics/UsageByOriginCard';
import { controlPlaneService } from '../../services/controlPlaneService';
import { CloudQuotaCard, CloudUsageTable } from './UserAnalyticsSections';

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
  const [cloudError, setCloudError] = useState<string | null>(null);

  const loadCloud = React.useCallback(async () => {
    if (isLocalMode) return;
    setLoadingCloud(true);
    setCloudError(null);
    try {
      const [analytics, sub] = await Promise.all([
        controlPlaneService.getMyAnalytics(),
        controlPlaneService.getMySubscription(),
      ]);
      setCloudData(analytics);
      setCloudQuota(sub);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'No se pudo cargar el consumo en la nube.');
    } finally {
      setLoadingCloud(false);
    }
  }, [isLocalMode]);

  useEffect(() => {
    void loadCloud();
  }, [loadCloud]);

  return (
    <main className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-4 sm:p-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3.5">
            <button type="button" onClick={onBackToChat} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-2 transition-all duration-200 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5 text-accent-soft" />
              <span>Volver al chat</span>
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2.5">
                <Activity className="w-5 h-5 text-emerald-400" />
                <span>Consumo de Tokens por Modelo</span>
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
                {isLocalMode ? 'Métricas locales de este dispositivo (sin cuota ni servidor).' : 'Tu consumo de tokens agrupado por modelo y límite asignado.'}
              </p>
            </div>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-medium border flex items-center gap-1.5 ${isLocalMode ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-sky-500/15 border-sky-500/30 text-sky-300'}`}>
            {isLocalMode ? <Cpu className="w-3.5 h-3.5" /> : <Cloud className="w-3.5 h-3.5" />}
            <span>{isLocalMode ? 'Modo Local' : 'Modo Nube'}</span>
          </span>
        </div>

        {!isLocalMode && loadingCloud && !cloudData && !cloudError && (
          <div className="rounded-2xl bg-surface border border-white/10 p-5 text-xs sm:text-sm text-gray-400">Cargando consumo en la nube…</div>
        )}

        {!isLocalMode && cloudError && (
          <div role="alert" className="rounded-2xl border border-accent/40 bg-accent-muted/15 p-4 text-xs sm:text-sm text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{cloudError}</span>
            <button type="button" onClick={() => void loadCloud()} disabled={loadingCloud} className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 text-xs font-medium transition-all duration-200 cursor-pointer disabled:opacity-50">
              {loadingCloud ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        )}

        {!isLocalMode && cloudQuota && !cloudQuota.exempt && (
          <CloudQuotaCard used={cloudQuota.used} limit={cloudQuota.limit} pctUsed={cloudQuota.pctUsed ?? 0} resetAt={cloudQuota.resetAt} />
        )}

        {!isLocalMode && cloudData && <CloudUsageTable loading={loadingCloud} rows={cloudData.byModel} />}

        {!isLocalMode && cloudData && (
          <UsageByOriginCard
            byOrigin={(cloudData as unknown as { byOrigin?: never[] }).byOrigin}
            byProvider={(cloudData as unknown as { byProvider?: never[] }).byProvider}
          />
        )}

        <TokenConsumptionSection userRole="user" isLocalMode={isLocalMode} engineOnline={engineOnline} />
      </div>
    </main>
  );
};

export default UserAnalyticsView;
