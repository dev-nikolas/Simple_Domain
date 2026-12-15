import React, { useEffect, useState, useCallback } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import {
  AnalyticsSummary,
  ControlPlaneUser,
  controlPlaneService,
} from '../../services/controlPlaneService';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  AnalystKpiCards,
  AnalystUserUsageTable,
} from './sections/AnalystMetricsSections';

interface AnalystDashboardViewProps {
  currentUser: ControlPlaneUser;
  onLogout: () => void;
  onBackToChat?: () => void;
}

export const AnalystDashboardView: React.FC<AnalystDashboardViewProps> = ({
  onBackToChat,
}) => {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await controlPlaneService.getAnalyticsSummary();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la analítica');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-canvas text-ink-primary font-sans p-4 sm:p-6">
      <div className="max-w-6xl w-full mx-auto space-y-6">
        <PageHeader
          title="Analítica y Consumo"
          subtitle="Métricas agregadas de solicitudes, tokens y actividad por usuario."
          icon={<Activity className="w-5 h-5 text-relic-muted" />}
          onBack={onBackToChat}
          actions={
            <button
              type="button"
              onClick={() => void loadSummary()}
              disabled={isLoading}
              className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-line-subtle text-xs text-ink-primary font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          }
        />

        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-relic-danger-subtle border border-relic-danger/40 text-xs text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadSummary()}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-line-subtle text-ink-primary font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        )}

        <AnalystKpiCards summary={summary} />
        <AnalystUserUsageTable summary={summary} isLoading={isLoading} />
      </div>
    </div>
  );
};

export default AnalystDashboardView;
