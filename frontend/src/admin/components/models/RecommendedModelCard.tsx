/**
 * Simple Domain — Tarjeta de modelo del catálogo recomendado.
 */

import React from 'react';
import { Download, Play } from 'lucide-react';
import { RecommendedModelItem } from '../../../types/models';
import { ModelFamilyLogo } from '../../../components/models/ModelFamilyLogo';
import { Badge, Button, Card } from '../../../components/ui';
import { formatCatalogSpecs } from './modelDisplayHelpers';
import { ModelSpecsRow } from './ModelSpecsRow';

export interface DiscoveredModel {
  id: string;
  slug: string;
  repoId: string;
  author?: string;
  displayName: string;
  taskLabel: string;
  description: string;
  recommendedQuant: 'q4_0_4x4' | 'int8_row';
  recommendedFwht: boolean;
  estimatedRelicSizeMB: number;
  sizeBytes?: number | null;
  sizeLabel?: string | null;
  weightKind?: string | null;
  sizeNote?: string | null;
  fitStatus: 'optimal' | 'tight' | 'incompatible_ram' | 'no_avx2';
  fitLabel: string;
  source: 'official' | 'huggingface';
}

interface RecommendedModelCardProps {
  rec: DiscoveredModel;
  existing?: RecommendedModelItem;
  isBusy: boolean;
  onDownload: (repoId: string) => void;
  onQuickConvert: (item: RecommendedModelItem, autoWarmup?: boolean) => void;
  onActivateModel?: (modelId: string) => void;
}

export const RecommendedModelCard: React.FC<RecommendedModelCardProps> = ({
  rec,
  existing,
  isBusy,
  onDownload,
  onQuickConvert,
  onActivateModel,
}) => {
  const isInstalled = existing?.installState === 'installed';
  const isReadyToConvert = existing?.installState === 'staging_ready';
  const isHeavyForServer = rec.fitStatus !== 'optimal';
  const specs = formatCatalogSpecs(rec.displayName, rec.repoId, rec.estimatedRelicSizeMB);

  return (
    <Card
      surface={1}
      padding="md"
      interactive
      className="flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <ModelFamilyLogo modelIdOrName={`${rec.repoId} ${rec.displayName}`} size={40} />
            <div className="min-w-0 space-y-1">
              <span className="block text-xs font-medium text-relic-muted">
                {rec.taskLabel}
              </span>
              <h3 className="text-base font-semibold text-relic-text truncate" title={rec.displayName}>
                {specs.cleanName}
              </h3>
              <p className="text-xs font-mono text-relic-muted truncate">{rec.repoId}</p>
            </div>
          </div>

          {isHeavyForServer && (
            <Badge tone="warn" className="shrink-0">
              Pesado para este servidor
            </Badge>
          )}
        </div>

        <p className="text-sm text-relic-muted leading-relaxed">{rec.description}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-relic-border">
        <ModelSpecsRow
          requiredRamGB={specs.requiredRamGB}
          speedLabel={specs.speedLabel}
          speedWarning={specs.speedWarning}
          idealFor={specs.idealFor}
        />

        {isInstalled ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => existing && onActivateModel?.(`models/${existing.slug}/${existing.slug}.relic`)}
          >
            <Badge tone="ok" className="px-0 py-0 bg-transparent border-0">
              Instalado
            </Badge>
          </Button>
        ) : isReadyToConvert && existing ? (
          <Button
            variant="primary"
            size="sm"
            disabled={isBusy}
            onClick={() => onQuickConvert(existing, true)}
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>Convertir y activar</span>
          </Button>
        ) : (
          <Button
            variant="primary"
            size="sm"
            disabled={isBusy}
            onClick={() => onDownload(rec.repoId)}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Descargar</span>
          </Button>
        )}
      </div>
    </Card>
  );
};
