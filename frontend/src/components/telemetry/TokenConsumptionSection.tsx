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
    <section aria-labelledby="consumption-heading" className="space-y-3 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="consumption-heading" className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyber-red" />
            <span>Consumo y Telemetría del Motor</span>
          </h2>
          <p className="text-xs text-gray-400">
            Métricas de inferencia, volumen de tokens procesados y estado de pre-calentamiento (Warmup).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {engineOnline && onWarmup && (
            <button
              type="button"
              onClick={onWarmup}
              disabled={isWarmingUp}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors active:scale-95 ${
                engineWarmedUp ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/50' : 'bg-cyber-red/20 border-cyber-red text-white hover:bg-cyber-red'
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${isWarmingUp ? 'animate-spin' : ''}`} />
              <span>{isWarmingUp ? 'Calentando...' : engineWarmedUp ? 'Caliente (Re-calentar)' : 'Calentar KV'}</span>
            </button>
          )}
          <button type="button" onClick={fetchTelemetry} disabled={isLoading} className="p-1.5 sm:p-2 rounded-lg bg-[#121521] hover:bg-[#1a1e2e] border border-[#2b3044] text-gray-300 hover:text-white cursor-pointer active:scale-95" title="Actualizar métricas">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-cyber-red' : ''}`} />
          </button>
          <button type="button" onClick={handleReset} className="p-1.5 sm:p-2 rounded-lg bg-[#121521] hover:bg-red-950/40 border border-[#2b3044] hover:border-red-500/50 text-gray-300 hover:text-red-300 cursor-pointer active:scale-95" title="Reiniciar contadores">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {services && <ServicesStatusCards services={services} isWarmingUp={isWarmingUp} onWarmup={onWarmup} />}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-2.5 sm:p-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] uppercase text-gray-400 font-bold truncate">Prompt</div>
          <div className="text-base sm:text-xl font-bold text-white truncate">{telemetry ? telemetry.promptTokens.toLocaleString() : '0'}</div>
          <div className="text-[9px] sm:text-[10px] text-gray-500 truncate">Tokens de entrada</div>
        </div>
        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-2.5 sm:p-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] uppercase text-cyber-red font-bold truncate">Generados</div>
          <div className="text-base sm:text-xl font-bold text-white truncate">{telemetry ? telemetry.completionTokens.toLocaleString() : '0'}</div>
          <div className="text-[9px] sm:text-[10px] text-gray-500 truncate">Tokens de salida</div>
        </div>
        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-2.5 sm:p-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] uppercase text-gray-400 font-bold truncate">Total</div>
          <div className="text-base sm:text-xl font-bold text-gray-100 truncate">{telemetry ? telemetry.totalTokens.toLocaleString() : '0'}</div>
          <div className="text-[9px] sm:text-[10px] text-gray-500 truncate">{telemetry?.totalRequests || 0} peticiones</div>
        </div>
        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-2.5 sm:p-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] uppercase text-gray-400 font-bold flex items-center gap-1 truncate">
            <Gauge className="w-3 h-3 text-cyber-red shrink-0" />
            <span className="truncate">Velocidad</span>
          </div>
          <div className="text-base sm:text-xl font-bold text-white truncate">
            {telemetry?.lastInference?.tokensPerSecond || telemetry?.averageTokensPerSec || 0}{' '}
            <span className="text-[10px] sm:text-xs text-gray-400 font-normal">tok/s</span>
          </div>
          <div className="text-[9px] sm:text-[10px] text-gray-500 truncate">Tasa medida</div>
        </div>
      </div>

      {telemetry?.usageByModel && Object.keys(telemetry.usageByModel).length > 0 && (
        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-3 sm:p-4 space-y-2">
          <div className="text-[11px] uppercase text-gray-400 font-bold">Desglose por Modelo</div>
          <div className="space-y-1.5">
            {Object.entries(telemetry.usageByModel).map(([modelId, u]) => (
              <div key={modelId} className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#10131f] border border-[#1d2236] rounded-lg px-3 py-2">
                <span className="text-gray-200 font-bold truncate max-w-[280px]">{modelId}</span>
                <div className="flex flex-wrap items-center gap-3 text-gray-400">
                  <span>In: <strong className="text-white">{u.promptTokens.toLocaleString()}</strong></span>
                  <span>Out: <strong className="text-cyber-red">{u.completionTokens.toLocaleString()}</strong></span>
                  <span>Req: <strong className="text-white">{u.requests}</strong></span>
                  <span>Avg: <strong className="text-white">{u.avgTokPerSec} tok/s</strong></span>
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
