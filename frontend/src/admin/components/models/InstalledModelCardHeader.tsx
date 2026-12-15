import React from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { InstalledRelicModel } from '../../../types/models';
import { ModelFamilyLogo } from '../../../components/models/ModelFamilyLogo';
import { ModelOriginBadge, inferModelOrigin } from '../../../components/models/ModelOriginBadge';
import type { ModelOrigin } from '../../../types/externalProviders';
import { Badge } from '../../../components/ui';
import { formatModelDisplayInfo } from './modelDisplayHelpers';
import { ModelSpecsRow } from './ModelSpecsRow';

interface InstalledModelCardHeaderProps {
  model: InstalledRelicModel;
  isActive: boolean;
  isLoadingState?: boolean;
  isDraft: boolean;
  showOriginBadge?: boolean;
}

export const InstalledModelCardHeader: React.FC<InstalledModelCardHeaderProps> = ({
  model: m,
  isActive,
  isLoadingState = false,
  isDraft,
  showOriginBadge = false,
}) => {
  const info = formatModelDisplayInfo(m);

  return (
    <div className="flex items-start gap-3 min-w-0">
      <ModelFamilyLogo modelIdOrName={`${m.id} ${m.displayName}`} size={40} />
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="text-sm font-semibold text-relic-text"
            title={m.displayName}
          >
            {info.cleanName}
          </span>

          <span className="font-mono text-xs text-relic-muted">
            {info.quantChip}
          </span>

          {info.isUncensored && (
            <Badge tone="warn" icon={<ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}>
              Sin censura
            </Badge>
          )}

          {showOriginBadge && (
            <ModelOriginBadge
              origin={inferModelOrigin(m.id, (m as { origin?: ModelOrigin }).origin)}
              blockedReason={(m as { blockedReason?: string | null }).blockedReason}
            />
          )}

          {isLoadingState && (
            <Badge tone="warn" icon={<Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}>
              Cargando
            </Badge>
          )}

          {!isLoadingState && isActive && (
            <Badge tone="ok">Activo</Badge>
          )}
        </div>

        <ModelSpecsRow
          requiredRamGB={info.requiredRamGB}
          speedLabel={info.speedLabel}
          speedWarning={info.speedWarning}
          idealFor={info.idealFor}
          extraNote={isDraft ? 'Acelerador activo' : null}
          title={m.relativePath}
        />
      </div>
    </div>
  );
};
