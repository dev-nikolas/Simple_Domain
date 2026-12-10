/**
 * Simple Domain — Tarjetas de Estado de Servidores y Resumen de Consumo para Usuario
 */

import React from 'react';
import { Activity, AlertTriangle, RefreshCw, Server } from 'lucide-react';
import { UserUsageSummary } from '../../services/controlPlaneService';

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
  <section aria-labelledby="consumption-heading" className="space-y-4 font-sans">
    <div className="flex items-center justify-between gap-2">
      <h2
        id="consumption-heading"
        className="text-base sm:text-lg font-semibold text-white flex items-center gap-2"
      >
        <Activity className="w-4 h-4 text-[#d65a6b]" />
        <span>Mi Consumo de Tokens</span>
      </h2>
      <button
        type="button"
        onClick={onRefresh}
        disabled={isLoading}
        className="px-3.5 py-1.5 rounded-full bg-[#1a1d24] hover:bg-[#222630] border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
        <span>Actualizar</span>
      </button>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
      <div className="p-5 rounded-2xl bg-[#14161c] border border-white/10 hover:border-white/20 transition-all duration-200">
        <div className="text-xs font-medium text-gray-400 mb-1.5">Tokens Totales</div>
        <div className="text-2xl font-mono font-semibold text-white">
          {(myUsage?.totalTokens ?? 0).toLocaleString()}
        </div>
        <div className="text-xs text-gray-500 mt-1.5">
          Prompt: <span className="font-mono text-gray-300">{(myUsage?.promptTokens ?? 0).toLocaleString()}</span> ·
          Completion: <span className="font-mono text-gray-300">{(myUsage?.completionTokens ?? 0).toLocaleString()}</span>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-[#14161c] border border-white/10 hover:border-white/20 transition-all duration-200">
        <div className="text-xs font-medium text-gray-400 mb-1.5">Peticiones</div>
        <div className="text-2xl font-mono font-semibold text-white">{myUsage?.totalRequests ?? 0}</div>
        <div className="text-xs text-gray-500 mt-1.5">Turnos procesados</div>
      </div>

      <div className="p-5 rounded-2xl bg-[#14161c] border border-white/10 hover:border-white/20 transition-all duration-200">
        <div className="text-xs font-medium text-gray-400 mb-1.5">Velocidad Media</div>
        <div className="text-2xl font-mono font-semibold text-amber-300">
          {(myUsage?.avgTokPerSec ?? 0).toFixed(1)}{' '}
          <span className="text-xs font-sans font-normal text-gray-400">tok/s</span>
        </div>
        <div className="text-xs text-gray-500 mt-1.5">Rendimiento promedio</div>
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
      <div className="bg-amber-950/30 border border-amber-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-sans">
        <div className="flex items-center gap-2.5 text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong className="font-mono">{services.relicEngine.activeModel || 'Modelo activo'}</strong> está en línea
            pero{' '}
            {services.relicEngine.warmingUp || isWarmingUp
              ? 'calentando...'
              : 'requiere calentamiento rápido (~1s) antes del primer turno.'}
          </span>
        </div>
        {onWarmup && !services.relicEngine.warmingUp && !isWarmingUp && (
          <button
            type="button"
            onClick={onWarmup}
            className="px-3.5 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-100 font-medium transition-all duration-200 cursor-pointer"
          >
            Calentar ahora
          </button>
        )}
      </div>
    )}

    <div className="rounded-2xl bg-[#14161c] border border-white/10 hover:border-white/20 transition-all duration-200 p-4 sm:p-5 space-y-3 font-sans">
      <div className="text-xs font-semibold text-gray-300 flex items-center gap-2">
        <Server className="w-4 h-4 text-[#d65a6b]" />
        <span>Estado de Servidores</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-[#0d0e11] border border-white/10 rounded-xl p-3.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">RELIC Engine</span>
            <span className={`font-medium ${services.relicEngine.online ? 'text-emerald-400' : 'text-red-400'}`}>
              {!services.relicEngine.online
                ? 'Offline'
                : services.relicEngine.warmingUp || isWarmingUp
                  ? 'Calentando'
                  : services.relicEngine.warmedUp
                    ? 'Caliente'
                    : 'Frío'}
            </span>
          </div>
          <div className="text-gray-400 font-mono text-[11px] truncate">
            {services.relicEngine.online
              ? `${services.relicEngine.latencyMs ?? 0} ms · ${services.relicEngine.lastWarmupMs > 0 ? `warmup ${services.relicEngine.lastWarmupMs}ms` : 'sin warmup'}`
              : 'Puerto inalcanzable'}
          </div>
        </div>

        <div className="bg-[#0d0e11] border border-white/10 rounded-xl p-3.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">Agentic Gateway</span>
            <span className="text-emerald-400 font-medium">Online</span>
          </div>
          <div className="text-gray-400 font-mono text-[11px] truncate">
            uptime {services.gateway.uptimeSec}s · {services.gateway.sessionsCount} sesiones
          </div>
        </div>

        <div className="bg-[#0d0e11] border border-white/10 rounded-xl p-3.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">RELIC MCP</span>
            <span className={`font-medium ${services.relicMcp.online ? 'text-emerald-400' : 'text-red-400'}`}>
              {services.relicMcp.online ? 'Online' : 'Offline'}
            </span>
          </div>
          <div className="text-gray-400 font-mono text-[11px] truncate">
            {services.relicMcp.toolsCount} herramientas · {services.relicMcp.latencyMs !== null ? `${services.relicMcp.latencyMs} ms` : 'standby'}
          </div>
        </div>
      </div>
    </div>
  </>
);
