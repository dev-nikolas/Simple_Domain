import React from 'react';
import { Gauge } from 'lucide-react';
import { TokenConsumptionTelemetry } from '../../types/models';

interface TokenConsumptionAdminPanelsProps {
  telemetry: TokenConsumptionTelemetry | null;
}

export const TokenConsumptionAdminPanels: React.FC<TokenConsumptionAdminPanelsProps> = ({ telemetry }) => (
  <>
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
  </>
);
