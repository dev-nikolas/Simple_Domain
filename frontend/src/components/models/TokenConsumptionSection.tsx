/**
 * Simple Domain — Sección de Telemetría y Consumo de Tokens
 */

import React, { useState, useEffect } from 'react';
import { Activity, AlertTriangle, Gauge, RefreshCw, RotateCcw, Server, Zap } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import { TokenConsumptionTelemetry } from '../../types/models';
import {
  controlPlaneService,
  UserRole,
  UserUsageSummary,
} from '../../services/controlPlaneService';

interface ServicesTelemetry {
  gateway: { online: boolean; uptimeSec: number; sessionsCount: number; memoriesCount: number };
  relicEngine: {
    online: boolean;
    latencyMs: number | null;
    modelLoaded: boolean;
    warmedUp: boolean;
    warmingUp: boolean;
    lastWarmupMs: number;
    activeModel: string | null;
  };
  relicMcp: { online: boolean; latencyMs: number | null; toolsCount: number };
}

interface TokenConsumptionSectionProps {
  userRole?: UserRole;
  engineOnline: boolean;
  engineWarmedUp?: boolean;
  onWarmup?: () => void;
  isWarmingUp?: boolean;
}

export const TokenConsumptionSection: React.FC<TokenConsumptionSectionProps> = ({
  userRole = 'admin',
  engineOnline,
  engineWarmedUp = false,
  onWarmup,
  isWarmingUp = false,
}) => {
  const [telemetry, setTelemetry] = useState<TokenConsumptionTelemetry | null>(null);
  const [services, setServices] = useState<ServicesTelemetry | null>(null);
  const [myUsage, setMyUsage] = useState<UserUsageSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchTelemetry = async () => {
    setIsLoading(true);
    try {
      if (userRole === 'user') {
        const summary = await controlPlaneService.getAnalyticsSummary();
        setMyUsage(summary.myUsage ?? null);
        return;
      }
      const [consRes, svcRes] = await Promise.allSettled([
        fetch(buildApiUrl('/v1/telemetry/consumption')),
        fetch(buildApiUrl('/v1/telemetry/services')),
      ]);
      if (consRes.status === 'fulfilled' && consRes.value.ok) {
        setTelemetry(await consRes.value.json());
      }
      if (svcRes.status === 'fulfilled' && svcRes.value.ok) {
        setServices(await svcRes.value.json());
      }
    } catch (err) {
      console.warn('[TokenConsumptionSection] Error cargando telemetria:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('¿Deseas reiniciar los contadores de consumo de tokens?')) return;
    try {
      const res = await fetch(buildApiUrl('/v1/telemetry/consumption/reset'), { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setTelemetry(data);
      }
    } catch (err) {
      console.warn('[TokenConsumptionSection] Error reiniciando contadores:', err);
    }
  };

  useEffect(() => {
    fetchTelemetry();
  }, []);

  if (userRole === 'user') {
    return (
      <section aria-labelledby="consumption-heading" className="space-y-3 font-mono">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="consumption-heading"
            className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2"
          >
            <Activity className="w-4 h-4 text-cyber-red" />
            <span>Mi Consumo de Tokens</span>
          </h2>
          <button
            type="button"
            onClick={fetchTelemetry}
            disabled={isLoading}
            className="px-2.5 py-1.5 rounded-lg border border-[#232736] bg-[#101117] hover:border-cyber-red text-xs text-gray-300 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-[#0e1017] border border-[#232736]">
            <div className="text-[11px] text-gray-400 uppercase mb-1">Tokens Totales</div>
            <div className="text-xl font-tech font-bold text-white">
              {(myUsage?.totalTokens ?? 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-gray-500 mt-1">
              Prompt: {(myUsage?.promptTokens ?? 0).toLocaleString()} · Completion:{' '}
              {(myUsage?.completionTokens ?? 0).toLocaleString()}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0e1017] border border-[#232736]">
            <div className="text-[11px] text-gray-400 uppercase mb-1">Peticiones</div>
            <div className="text-xl font-tech font-bold text-white">
              {myUsage?.requestsCount ?? 0}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0e1017] border border-[#232736]">
            <div className="text-[11px] text-gray-400 uppercase mb-1">Velocidad Media</div>
            <div className="text-xl font-tech font-bold text-amber-300">
              {(myUsage?.avgTokPerSec ?? 0).toFixed(1)} tok/s
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="consumption-heading" className="space-y-3 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="consumption-heading"
            className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2"
          >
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
                engineWarmedUp
                  ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/50'
                  : 'bg-cyber-red/20 border-cyber-red text-white hover:bg-cyber-red'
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
            className="p-1.5 sm:p-2 rounded-lg bg-[#121521] hover:bg-[#1a1e2e] border border-[#2b3044] text-gray-300 hover:text-white cursor-pointer active:scale-95"
            title="Actualizar métricas"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-cyber-red' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="p-1.5 sm:p-2 rounded-lg bg-[#121521] hover:bg-red-950/40 border border-[#2b3044] hover:border-red-500/50 text-gray-300 hover:text-red-300 cursor-pointer active:scale-95"
            title="Reiniciar contadores"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {services?.relicEngine.online && services.relicEngine.modelLoaded && !services.relicEngine.warmedUp && (
        <div className="bg-amber-950/30 border border-amber-500/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>{services.relicEngine.activeModel || 'Modelo activo'}</strong> está en línea pero{' '}
              {services.relicEngine.warmingUp || isWarmingUp ? 'calentando...' : 'requiere calentamiento rápido (~1s) antes del primer turno.'}
            </span>
          </div>
          {onWarmup && !services.relicEngine.warmingUp && !isWarmingUp && (
            <button
              type="button"
              onClick={onWarmup}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400 text-amber-100 font-bold cursor-pointer"
            >
              Calentar ahora
            </button>
          )}
        </div>
      )}

      {services && (
        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-3 sm:p-4 space-y-2.5">
          <div className="text-[11px] uppercase text-gray-400 font-bold flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5 text-cyber-red" />
            <span>Estado de Servidores</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
            <div className="bg-[#10131f] border border-[#1d2236] rounded-lg p-2.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">RELIC Engine</span>
                <span className={services.relicEngine.online ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                  {!services.relicEngine.online
                    ? 'OFFLINE'
                    : services.relicEngine.warmingUp || isWarmingUp
                    ? 'CALENTANDO'
                    : services.relicEngine.warmedUp
                    ? 'CALIENTE'
                    : 'FRÍO'}
                </span>
              </div>
              <div className="text-gray-400 truncate">
                {services.relicEngine.online
                  ? `${services.relicEngine.latencyMs ?? 0} ms · ${services.relicEngine.lastWarmupMs > 0 ? `warmup ${services.relicEngine.lastWarmupMs}ms` : 'sin warmup'}`
                  : 'Puerto inalcanzable'}
              </div>
            </div>

            <div className="bg-[#10131f] border border-[#1d2236] rounded-lg p-2.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Agentic Gateway</span>
                <span className="text-emerald-400 font-bold">ONLINE</span>
              </div>
              <div className="text-gray-400 truncate">
                uptime {services.gateway.uptimeSec}s · {services.gateway.sessionsCount} sesiones
              </div>
            </div>

            <div className="bg-[#10131f] border border-[#1d2236] rounded-lg p-2.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">RELIC MCP</span>
                <span className={services.relicMcp.online ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                  {services.relicMcp.online ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>
              <div className="text-gray-400 truncate">
                {services.relicMcp.toolsCount} herramientas · {services.relicMcp.latencyMs !== null ? `${services.relicMcp.latencyMs} ms` : 'standby'}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-2.5 sm:p-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] uppercase text-gray-400 font-bold truncate">Prompt</div>
          <div className="text-base sm:text-xl font-bold text-white truncate">
            {telemetry ? telemetry.promptTokens.toLocaleString() : '0'}
          </div>
          <div className="text-[9px] sm:text-[10px] text-gray-500 truncate">Tokens de entrada</div>
        </div>

        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-2.5 sm:p-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] uppercase text-cyber-red font-bold truncate">Generados</div>
          <div className="text-base sm:text-xl font-bold text-white truncate">
            {telemetry ? telemetry.completionTokens.toLocaleString() : '0'}
          </div>
          <div className="text-[9px] sm:text-[10px] text-gray-500 truncate">Tokens de salida</div>
        </div>

        <div className="bg-[#0b0d14] border border-[#232738] rounded-xl p-2.5 sm:p-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] uppercase text-gray-400 font-bold truncate">Total</div>
          <div className="text-base sm:text-xl font-bold text-gray-100 truncate">
            {telemetry ? telemetry.totalTokens.toLocaleString() : '0'}
          </div>
          <div className="text-[9px] sm:text-[10px] text-gray-500 truncate">
            {telemetry?.totalRequests || 0} peticiones
          </div>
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
              <div
                key={modelId}
                className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#10131f] border border-[#1d2236] rounded-lg px-3 py-2"
              >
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
