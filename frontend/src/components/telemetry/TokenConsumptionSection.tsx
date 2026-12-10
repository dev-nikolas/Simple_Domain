/**
 * Simple Domain — Sección de Telemetría y Consumo de Tokens
 */

import React from 'react';
import { Activity, RefreshCw, RotateCcw, Zap } from 'lucide-react';
import { UserRole } from '../../services/controlPlaneService';
import { ServicesStatusCards, UserTokenConsumptionView } from './TokenConsumptionCards';
import { TokenConsumptionAdminPanels } from './TokenConsumptionAdminPanels';
import { useTokenConsumptionTelemetry } from './useTokenConsumptionTelemetry';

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
  const { telemetry, services, myUsage, isLoading, fetchTelemetry, handleReset } =
    useTokenConsumptionTelemetry({ userRole, isLocalMode });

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
      <TokenConsumptionAdminPanels telemetry={telemetry} />
    </section>
  );
};

export default TokenConsumptionSection;
