import { useCallback, useEffect, useState } from 'react';
import { buildApiUrl } from '../../config/endpoints';
import { TokenConsumptionTelemetry } from '../../types/models';
import { controlPlaneService, getStoredToken, UserRole, UserUsageSummary } from '../../services/controlPlaneService';
import { ServicesTelemetry } from './TokenConsumptionCards';

async function fetchTelemetryConsumption(): Promise<TokenConsumptionTelemetry | null> {
  const res = await fetch(buildApiUrl('/v1/telemetry/consumption'));
  if (!res.ok) return null;
  return (await res.json()) as TokenConsumptionTelemetry;
}

interface UseTokenConsumptionTelemetryOptions {
  userRole: UserRole;
  isLocalMode: boolean;
}

export function useTokenConsumptionTelemetry({
  userRole,
  isLocalMode,
}: UseTokenConsumptionTelemetryOptions) {
  const [telemetry, setTelemetry] = useState<TokenConsumptionTelemetry | null>(null);
  const [services, setServices] = useState<ServicesTelemetry | null>(null);
  const [myUsage, setMyUsage] = useState<UserUsageSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTelemetry = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (userRole === 'user') {
        if (isLocalMode || !getStoredToken()) {
          const cons = await fetchTelemetryConsumption();
          if (!cons) throw new Error('No se pudo cargar la telemetría local.');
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
      let gotAny = false;
      if (consRes.status === 'fulfilled' && consRes.value.ok) { setTelemetry(await consRes.value.json()); gotAny = true; }
      if (svcRes.status === 'fulfilled' && svcRes.value.ok) { setServices(await svcRes.value.json()); gotAny = true; }
      if (!gotAny) throw new Error('No se pudo cargar la telemetría del motor.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la telemetría.');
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

  return { telemetry, services, myUsage, isLoading, error, fetchTelemetry, handleReset };
}
