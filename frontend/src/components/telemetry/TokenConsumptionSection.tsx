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
  const { telemetry, services, myUsage, isLoading, error, fetchTelemetry, handleReset } =
    useTokenConsumptionTelemetry({ userRole, isLocalMode });

  if (userRole === 'user') {
    return (
      <div className="space-y-3">
        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-relic-danger-subtle border border-relic-danger/40 text-xs text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={fetchTelemetry} disabled={isLoading} className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium transition-all duration-200 cursor-pointer disabled:opacity-50">
              {isLoading ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        )}
        <UserTokenConsumptionView myUsage={myUsage} isLoading={isLoading} onRefresh={fetchTelemetry} />
      </div>
    );
  }

  return (
    <section aria-labelledby="consumption-heading" className="space-y-4 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="consumption-heading" className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-relic-muted" />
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
                  : 'bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg'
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
            aria-label="Actualizar métricas de telemetría"
            className="p-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-300 hover:text-white transition-all duration-200 cursor-pointer disabled:opacity-50"
            title="Actualizar métricas"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-relic-muted' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reiniciar contadores de consumo"
            className="p-2 rounded-full bg-surface-elevated hover:bg-relic-danger-subtle border border-white/10 hover:border-relic-border-strong text-gray-300 hover:text-danger-soft transition-all duration-200 cursor-pointer"
            title="Reiniciar contadores"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-2xl bg-relic-danger-subtle border border-relic-danger/40 text-xs text-danger-soft flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={fetchTelemetry} disabled={isLoading} className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium transition-all duration-200 cursor-pointer disabled:opacity-50">
            {isLoading ? 'Reintentando...' : 'Reintentar'}
          </button>
        </div>
      )}
      {services && <ServicesStatusCards services={services} isWarmingUp={isWarmingUp} onWarmup={onWarmup} />}
      <TokenConsumptionAdminPanels telemetry={telemetry} />
    </section>
  );
};

export default TokenConsumptionSection;
