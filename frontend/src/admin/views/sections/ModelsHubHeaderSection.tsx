import React from 'react';
import { Clock, HardDrive, Loader2, RefreshCw } from 'lucide-react';
import { InstalledRelicModel, StagingModelItem } from '../../../types/models';
import { UserRole } from '../../../services/controlPlaneService';
import { Badge, Button, Tabs } from '../../../components/ui';
import { normalizeModelTitle } from '../../components/models/modelDisplayHelpers';

export type ModelsTab = 'installed' | 'add' | 'cartridges';

export const ModelsHubHeader: React.FC<{
  onBackToChat?: () => void;
  activeModel: InstalledRelicModel | null;
  engineOnline: boolean;
  engineWarmedUp: boolean;
  freeDiskGB: number | null;
  isLoading: boolean;
  onRefresh: () => void;
}> = ({
  activeModel,
  engineOnline,
  engineWarmedUp,
  freeDiskGB,
  isLoading,
  onRefresh,
}) => {
  const statusTone = engineOnline ? (engineWarmedUp ? 'ok' : 'warn') : 'neutral';
  const statusLabel = engineOnline ? (engineWarmedUp ? 'Listo' : 'Cargando') : 'En espera';

  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-relic-border">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-relic-text tracking-tight">
            Modelos de IA
          </h1>
          <Badge
            tone={statusTone}
            icon={
              statusTone === 'warn' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : statusTone === 'neutral' ? (
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              ) : undefined
            }
          >
            {statusLabel}
          </Badge>
        </div>
        <p className="text-sm text-relic-muted truncate">
          Modelo activo:{' '}
          <span className="text-relic-text font-medium">
            {activeModel ? normalizeModelTitle(activeModel.displayName, activeModel.id) : 'Ninguno'}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 shrink-0">
        {freeDiskGB !== null && (
          <div className="inline-flex items-center gap-2 text-xs text-relic-muted">
            <HardDrive className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums">{freeDiskGB} GB libres</span>
          </div>
        )}
        <Button
          variant="secondary"
          size="sm"
          loading={isLoading}
          onClick={onRefresh}
        >
          {!isLoading && <RefreshCw className="w-4 h-4 text-relic-muted" aria-hidden="true" />}
          <span>Actualizar</span>
        </Button>
      </div>
    </header>
  );
};

export const ModelsHubTabBar: React.FC<{
  activeTab: ModelsTab;
  onSelectTab: (tab: ModelsTab) => void;
  installedCount: number;
  recommendedCount: number;
  staging: StagingModelItem[];
  userRole: UserRole;
}> = ({ activeTab, onSelectTab, installedCount, recommendedCount, staging, userRole }) => {
  const items: Array<{ id: ModelsTab; label: string; count?: number }> = [
    { id: 'installed', label: 'Instalados', count: installedCount },
    {
      id: 'add',
      label: staging.length > 0 ? `Añadir modelo (${staging.length} en cola)` : 'Añadir modelo',
      count: recommendedCount,
    },
  ];
  if (userRole !== 'user') {
    items.push({ id: 'cartridges', label: 'Cartuchos' });
  }

  return (
    <Tabs
      ariaLabel="Secciones de modelos de IA"
      items={items}
      value={activeTab}
      onChange={onSelectTab}
    />
  );
};
