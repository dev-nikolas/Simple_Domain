/**
 * Simple Domain — Sección de Telemetría y Consumo de Tokens
 */

import React, { useState, useEffect } from 'react';
import { Activity, Gauge, RefreshCw, RotateCcw, Zap } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';
import { TokenConsumptionTelemetry } from '../../types/models';

interface TokenConsumptionSectionProps {
  engineOnline: boolean;
  engineWarmedUp?: boolean;
  onWarmup?: () => void;
  isWarmingUp?: boolean;
}

export const TokenConsumptionSection: React.FC<TokenConsumptionSectionProps> = ({
  engineOnline,
  engineWarmedUp = false,
  onWarmup,
  isWarmingUp = false,
}) => {
  const [telemetry, setTelemetry] = useState<TokenConsumptionTelemetry | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchTelemetry = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(buildApiUrl('/v1/telemetry/consumption'));
      if (res.ok) {
        const data = await res.json();
        setTelemetry(data);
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
    </section>
  );
};

export default TokenConsumptionSection;
