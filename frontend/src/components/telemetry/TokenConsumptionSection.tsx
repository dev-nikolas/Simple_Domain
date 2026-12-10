/**
 * Simple Domain — Sección de Telemetría y Consumo de Tokens
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Activity, Gauge, RefreshCw, RotateCcw, Zap } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import { TokenConsumptionTelemetry } from '../../types/models';
import { controlPlaneService, getStoredToken, UserRole, UserUsageSummary } from '../../services/controlPlaneService';
import { ServicesStatusCards, ServicesTelemetry, UserTokenConsumptionView } from './TokenConsumptionCards';

async function fetchTelemetryConsumption(): Promise<TokenConsumptionTelemetry | null> {
  const res = await fetch(buildApiUrl('/v1/telemetry/consumption'));
  if (!res.ok) return null;
  return (await res.json()) as TokenConsumptionTelemetry;
}

interface TokenConsumptionSectionProps {
  userRole?: UserRole;
  isLocalMode?: boolean;
  engineOnline: boolean;
  engineWarmedUp?: boolean;
  onWarmup?: () => void;
  isWarmingUp?: boolean;
}

export const TokenConsumptionSection: React.FC<TokenConsumptionSectionProps> = ({
  userRole = 'admin',
  isLocalMode = false,
  engineOnline,
  engineWarmedUp = false,
  onWarmup,
  isWarmingUp = false,
}) => {
  const [telemetry, setTelemetry] = useState<TokenConsumptionTelemetry | null>(null);
  const [services, setServices] = useState<ServicesTelemetry | null>(null);
  const [myUsage, setMyUsage] = useState<UserUsageSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchTelemetry = useCallback(async () => {
    setIsLoading(true);
    try {
      if (userRole === 'user') {
        if (isLocalMode || !getStoredToken()) {
          const cons = await fetchTelemetryConsumption();
          if (cons) {
            setMyUsage({
              userId: 'local',
              activeAccount: true,
              promptTokens: cons.promptTokens ?? 0,
              completionTokens: cons.completionTokens ?? 0,
              totalTokens: cons.totalTokens ?? 0,
              totalRequests: cons.totalRequests ?? 0,
              avgTokPerSec: cons.averageTokensPerSec ?? 0,
              avgLatencyMs: cons.lastInference?.durationMs ?? 0,
            });
          } else {
            setMyUsage(null);
          }
          return;
        }
        const summary = await controlPlaneService.getAnalyticsSummary();
        setMyUsage(summary.myUsage ?? null);
        return;
      }
      const [consRes, svcRes] = await Promise.allSettled([
        fetch(buildApiUrl('/v1/telemetry/consumption')),
        fetch(buildApiUrl('/v1/telemetry/services')),
      ]);
      if (consRes.status === 'fulfilled' && consRes.value.ok) setTelemetry(await consRes.value.json());
      if (svcRes.status === 'fulfilled' && svcRes.value.ok) setServices(await svcRes.value.json());
    } catch (err) {
      console.warn('[TokenConsumptionSection] Error cargando telemetria:', err);
    } finally {
      setIsLoading(false);
    }
  }, [userRole, isLocalMode]);

  const handleReset = async () => {
    if (!window.confirm('¿Deseas reiniciar los contadores de consumo de tokens?')) return;
    try {
      const res = await fetch(buildApiUrl('/v1/telemetry/consumption/reset'), { method: 'POST' });
      if (res.ok) setTelemetry(await res.json());
    } catch (err) {
      console.warn('[TokenConsumptionSection] Error reiniciando contadores:', err);
    }
  };

  useEffect(() => {
    fetchTelemetry();
  }, [fetchTelemetry]);

  if (userRole === 'user') {
    return <UserTokenConsumptionView myUsage={myUsage} isLoading={isLoading} onRefresh={fetchTelemetry} />;
  }

  return (
    <section aria-labelledby="consumption-heading" className="space-y-4 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="consumption-heading" className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-accent-soft" />
            <span>Consumo y Telemetría del Motor</span>
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Métricas de inferencia, volumen de tokens procesados y estado de pre-calentamiento (Warmup).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {engineOnline && onWarmup && (
            <button
              type="button"
              onClick={onWarmup}
              disabled={isWarmingUp}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all duration-200 disabled:opacity-50 ${
                engineWarmedUp
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-accent-muted hover:bg-accent text-white'
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${isWarmingUp ? 'animate-spin' : ''}`} />
              <span>{isWarmingUp ? 'Calentando...' : engineWarmedUp ? 'Caliente (Re-calentar)' : 'Calentar KV'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={fetchTelemetry}
            disabled={isLoading}
            className="p-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white transition-all duration-200 cursor-pointer"
            title="Actualizar métricas"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-accent-soft' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="p-2 rounded-full bg-surface-elevated hover:bg-accent-muted/20 border border-white/10 hover:border-accent-muted/50 text-gray-300 hover:text-red-300 transition-all duration-200 cursor-pointer"
            title="Reiniciar contadores"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {services && <ServicesStatusCards services={services} isWarmingUp={isWarmingUp} onWarmup={onWarmup} />}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-4 space-y-1 min-w-0">
          <div className="text-xs text-gray-400 font-medium truncate">Prompt</div>
          <div className="text-lg sm:text-xl font-mono font-semibold text-white truncate">
            {telemetry ? telemetry.promptTokens.toLocaleString() : '0'}
          </div>
          <div className="text-[11px] text-gray-500 truncate">Tokens de entrada</div>
        </div>
        <div className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-4 space-y-1 min-w-0">
          <div className="text-xs text-accent-soft font-medium truncate">Generados</div>
          <div className="text-lg sm:text-xl font-mono font-semibold text-white truncate">
            {telemetry ? telemetry.completionTokens.toLocaleString() : '0'}
          </div>
          <div className="text-[11px] text-gray-500 truncate">Tokens de salida</div>
        </div>
        <div className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-4 space-y-1 min-w-0">
          <div className="text-xs text-gray-400 font-medium truncate">Total</div>
          <div className="text-lg sm:text-xl font-mono font-semibold text-gray-100 truncate">
            {telemetry ? telemetry.totalTokens.toLocaleString() : '0'}
          </div>
          <div className="text-[11px] text-gray-500 truncate">
            <span className="font-mono">{telemetry?.totalRequests || 0}</span> peticiones
          </div>
        </div>
        <div className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-4 space-y-1 min-w-0">
          <div className="text-xs text-gray-400 font-medium flex items-center gap-1.5 truncate">
            <Gauge className="w-3.5 h-3.5 text-accent-soft shrink-0" />
            <span className="truncate">Velocidad</span>
          </div>
          <div className="text-lg sm:text-xl font-mono font-semibold text-white truncate">
            {telemetry?.lastInference?.tokensPerSecond || telemetry?.averageTokensPerSec || 0}{' '}
            <span className="text-xs font-sans text-gray-400 font-normal">tok/s</span>
          </div>
          <div className="text-[11px] text-gray-500 truncate">Tasa medida</div>
        </div>
      </div>

      {telemetry?.usageByModel && Object.keys(telemetry.usageByModel).length > 0 && (
        <div className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-4 sm:p-5 space-y-3">
          <div className="text-xs font-semibold text-gray-300">Desglose por Modelo</div>
          <div className="space-y-2">
            {Object.entries(telemetry.usageByModel).map(([modelId, u]) => (
              <div
                key={modelId}
                className="flex flex-wrap items-center justify-between gap-2 text-xs bg-canvas border border-white/10 rounded-xl px-4 py-2.5"
              >
                <span className="font-mono text-gray-200 font-medium truncate max-w-[280px]">{modelId}</span>
                <div className="flex flex-wrap items-center gap-3 text-gray-400">
                  <span>In: <strong className="font-mono text-white">{u.promptTokens.toLocaleString()}</strong></span>
                  <span>Out: <strong className="font-mono text-accent-soft">{u.completionTokens.toLocaleString()}</strong></span>
                  <span>Req: <strong className="font-mono text-white">{u.requests}</strong></span>
                  <span>Avg: <strong className="font-mono text-white">{u.avgTokPerSec} tok/s</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default TokenConsumptionSection;
