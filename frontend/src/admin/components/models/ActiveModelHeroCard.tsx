import React from 'react';
import { Cpu, Flame, Loader2, ShieldAlert } from 'lucide-react';
import { InstalledRelicModel } from '../../../types/models';
import { ModelFamilyLogo } from '../../../components/models/ModelFamilyLogo';
import { Badge, Button, Card } from '../../../components/ui';
import { formatModelDisplayInfo } from './modelDisplayHelpers';

interface ActiveModelHeroCardProps {
  model: InstalledRelicModel | null;
  isWarmingUp: boolean;
  isSwitching: boolean;
  onWarmup?: () => void;
}

export const ActiveModelHeroCard: React.FC<ActiveModelHeroCardProps> = ({
  model,
  isWarmingUp,
  isSwitching,
  onWarmup,
}) => {
  if (!model) {
    return (
      <Card surface={1} padding="md" bordered className="flex items-center gap-4">
        <div className="w-10 h-10 rounded-control bg-relic-surface-2 flex items-center justify-center text-relic-muted shrink-0">
          <Cpu className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1">
          <h2 className="text-base font-semibold text-relic-text">Ningún modelo activo</h2>
          <p className="text-sm text-relic-muted">
            Selecciona un modelo instalado abajo para cargarlo en memoria del servidor.
          </p>
        </div>
      </Card>
    );
  }

  const info = formatModelDisplayInfo(model);
  const isLoadingState = isSwitching || isWarmingUp;

  return (
    <Card surface={2} padding="md" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <ModelFamilyLogo modelIdOrName={`${model.id} ${model.displayName}`} size={40} />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-relic-muted">Modelo activo</span>
              <Badge
                tone={isLoadingState ? 'warn' : 'ok'}
                icon={
                  isLoadingState ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : undefined
                }
              >
                {isLoadingState ? 'Cargando' : 'En uso'}
              </Badge>
              {info.isUncensored && (
                <Badge tone="warn" icon={<ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}>
                  Sin censura
                </Badge>
              )}
            </div>
            <h2 className="text-base font-semibold text-relic-text truncate">{info.cleanName}</h2>
          </div>
        </div>

        {onWarmup && (
          <Button
            variant="secondary"
            size="sm"
            loading={isWarmingUp}
            disabled={isSwitching}
            onClick={onWarmup}
          >
            {!isWarmingUp && <Flame className="w-4 h-4 text-relic-muted" aria-hidden="true" />}
            <span>{isWarmingUp ? 'Precargando…' : 'Precargar modelo'}</span>
          </Button>
        )}
      </div>

      {isLoadingState && (
        <div
          className="space-y-1.5"
          role="status"
          aria-live="polite"
          data-testid="model-warmup-progress"
        >
          <div className="flex items-center justify-between text-xs text-relic-muted">
            <span>
              {isSwitching
                ? 'Cambiando modelo activo en el servidor…'
                : 'Precargando pesos y contexto en memoria…'}
            </span>
            <span className="font-mono text-relic-warn">En curso</span>
          </div>
          <div className="w-full h-1.5 bg-relic-bg rounded-badge overflow-hidden border border-relic-border">
            <div className="h-full w-2/5 bg-relic-accent rounded-badge animate-pulse" />
          </div>
        </div>
      )}

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-relic-border pt-4 items-start">
        <div className="space-y-1 min-w-0">
          <dt className="text-xs text-relic-muted">RAM requerida</dt>
          <dd className="text-sm font-mono font-medium text-relic-text tabular-nums leading-5">
            ~{info.requiredRamGB} GB
          </dd>
        </div>
        <div className="space-y-1 min-w-0 sm:border-l sm:border-relic-border sm:pl-4">
          <dt className="text-xs text-relic-muted">Velocidad esperada</dt>
          <dd className="text-sm font-mono font-medium text-relic-text truncate leading-5">
            {info.speedLabel}
          </dd>
        </div>
        <div className="space-y-1 min-w-0 sm:border-l sm:border-relic-border sm:pl-4">
          <dt className="text-xs text-relic-muted">Ideal para</dt>
          <dd className="text-sm font-medium text-relic-text truncate leading-5">{info.idealFor}</dd>
        </div>
      </dl>
    </Card>
  );
};
