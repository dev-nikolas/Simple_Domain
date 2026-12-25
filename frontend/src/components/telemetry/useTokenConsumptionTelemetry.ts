import { useCallback, useEffect, useState } from 'react';
import { buildApiUrl } from '../../config/endpoints';
import { TokenConsumptionTelemetry } from '../../types/models';
import { controlPlaneService, getStoredToken, UserRole, UserUsageSummary } from '../../services/controlPlaneService';
import { ServicesTelemetry } from './TokenConsumptionCards';
import { confirmDialog } from '../ui/confirmDialog';

function telemetryHeaders(): Record<string, string> {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchTelemetryConsumption(): Promise<TokenConsumptionTelemetry | null> {
  const res = await fetch(buildApiUrl('/v1/telemetry/consumption'), {
    headers: telemetryHeaders(),
    signal: AbortSignal.timeout(15000),
  });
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
      const headers = telemetryHeaders();
      const [consRes, svcRes] = await Promise.allSettled([
        fetch(buildApiUrl('/v1/telemetry/consumption'), { headers, signal: AbortSignal.timeout(15000) }),
        fetch(buildApiUrl('/v1/telemetry/services'), { headers, signal: AbortSignal.timeout(15000) }),
      ]);
      let gotAny = false;
      if (consRes.status === 'fulfilled' && consRes.value.ok) { setTelemetry(await consRes.value.json()); gotAny = true; }
      if (svcRes.status === 'fulfilled' && svcRes.value.ok) { setServices(await svcRes.value.json()); gotAny = true; }
      if (!gotAny) throw new Error('No se pudo cargar la telemetría del motor.');
    } catch (err) {
      setError(err instanceof Error && err.name === 'TimeoutError'
        ? 'Tiempo de espera agotado al consultar telemetría.'
        : err instanceof Error ? err.message : 'No se pudo cargar la telemetría.');
    } finally {
      setIsLoading(false);
    }
  }, [userRole, isLocalMode]);

  const handleReset = async () => {
    const confirmed = await confirmDialog({
      title: 'Reiniciar contadores',
      message: '¿Deseas reiniciar los contadores de consumo de tokens?',
      confirmLabel: 'Reiniciar',
      tone: 'danger',
    });
    if (!confirmed) return;
    setError(null);
    try {
      const res = await fetch(buildApiUrl('/v1/telemetry/consumption/reset'), {
        method: 'POST',
        headers: telemetryHeaders(),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) {
        setError(`No se pudieron reiniciar los contadores (${res.status}).`);
        return;
      }
      setTelemetry(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al reiniciar contadores.');
    }
  };

  useEffect(() => {
    void fetchTelemetry();
  }, [fetchTelemetry]);

  return { telemetry, services, myUsage, isLoading, error, fetchTelemetry, handleReset };
}
