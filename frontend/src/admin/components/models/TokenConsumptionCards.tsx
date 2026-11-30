/**
 * Simple Domain — Tarjetas de Estado de Servidores y Resumen de Consumo para Usuario
 */

import React from 'react';
import { Activity, AlertTriangle, RefreshCw, Server } from 'lucide-react';
import { UserUsageSummary } from '../../../services/controlPlaneService';

export interface ServicesTelemetry {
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

export const UserTokenConsumptionView: React.FC<{
  myUsage: UserUsageSummary | null;
  isLoading: boolean;
  onRefresh: () => void;
}> = ({ myUsage, isLoading, onRefresh }) => (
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
        onClick={onRefresh}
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
        <div className="text-xl font-tech font-bold text-white">{myUsage?.requestsCount ?? 0}</div>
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

export const ServicesStatusCards: React.FC<{
  services: ServicesTelemetry;
  isWarmingUp: boolean;
  onWarmup?: () => void;
}> = ({ services, isWarmingUp, onWarmup }) => (
  <>
    {services.relicEngine.online && services.relicEngine.modelLoaded && !services.relicEngine.warmedUp && (
      <div className="bg-amber-950/30 border border-amber-500/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>{services.relicEngine.activeModel || 'Modelo activo'}</strong> está en línea pero{' '}
            {services.relicEngine.warmingUp || isWarmingUp
              ? 'calentando...'
              : 'requiere calentamiento rápido (~1s) antes del primer turno.'}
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
  </>
);
