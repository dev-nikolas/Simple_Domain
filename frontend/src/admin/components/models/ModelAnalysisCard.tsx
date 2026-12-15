/**
 * Simple Domain — Tarjeta de Resultado de Análisis O(1) para ModelFilesBrowser
 */

import React, { useState } from 'react';
import { Cpu } from 'lucide-react';
import { Button, Card, Select } from '../../../components/ui';
import { ActionableErrorCard, ActionableErrorPayload } from './ActionableErrorCard';

export interface AnalysisResult {
  ok: boolean;
  classification?: string;
  targetPath?: string;
  shardsCount?: number;
  totalBytes?: number;
  estimatedRelicBytes?: number;
  archMeta?: { modelType: string; hiddenSize: number; numLayers: number; vocabSize: number } | null;
  warnings?: string[];
  error?: ActionableErrorPayload;
}

interface ModelAnalysisCardProps {
  analysis: AnalysisResult;
  isBusy: boolean;
  onConvertTarget: (targetPath: string, quant: 'q4_0_4x4' | 'int8_row', fwht: boolean) => void;
  onOpenRoot: () => void;
  onJumpToRecommended?: () => void;
}

export const ModelAnalysisCard: React.FC<ModelAnalysisCardProps> = ({
  analysis,
  isBusy,
  onConvertTarget,
  onOpenRoot,
  onJumpToRecommended,
}) => {
  const [quant, setQuant] = useState<'q4_0_4x4' | 'int8_row'>('q4_0_4x4');

  if (!analysis.ok && analysis.error) {
    return (
      <ActionableErrorCard
        error={analysis.error}
        onRecoveryAction={(act) => {
          if (act.type === 'open_browser') onOpenRoot();
          else if (act.type === 'download_hf') onJumpToRecommended?.();
        }}
      />
    );
  }

  if (!analysis.ok) return null;

  return (
    <Card surface={2} padding="sm" className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <span className="text-xs font-medium text-relic-muted">
            {analysis.classification}
          </span>
          <h3 className="text-sm font-semibold font-mono text-relic-text truncate">
            {analysis.targetPath}
          </h3>
        </div>
        <span className="text-xs text-relic-muted font-mono tabular-nums">
          {analysis.shardsCount} archivo(s) ·{' '}
          {((analysis.totalBytes || 0) / 1024 ** 3).toFixed(2)} GB
        </span>
      </div>

      {analysis.archMeta && (
        <p className="text-xs text-relic-muted font-mono">
          arch={analysis.archMeta.modelType} · d_model={analysis.archMeta.hiddenSize} · capas=
          {analysis.archMeta.numLayers} · vocab={analysis.archMeta.vocabSize}
        </p>
      )}

      {analysis.warnings && analysis.warnings.length > 0 && (
        <p className="text-xs text-relic-warn bg-relic-warn-subtle p-3 rounded-control">
          {analysis.warnings[0]}
        </p>
      )}

      {analysis.classification !== 'RELIC_BINARY' && analysis.targetPath && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-relic-border">
          <Select
            aria-label="Cuantización de conversión"
            value={quant}
            onChange={(e) => setQuant(e.target.value as 'q4_0_4x4' | 'int8_row')}
            options={[
              { value: 'q4_0_4x4', label: 'Q4_0_4X4 + FWHT (Compacto SIMD)' },
              { value: 'int8_row', label: 'INT8_ROW (Máxima Precisión)' },
            ]}
          />
          <Button
            variant="primary"
            size="sm"
            disabled={isBusy}
            onClick={() => onConvertTarget(analysis.targetPath!, quant, quant === 'q4_0_4x4')}
          >
            <Cpu className="w-4 h-4" aria-hidden="true" />
            <span>Convertir a .relic</span>
          </Button>
        </div>
      )}
    </Card>
  );
};
