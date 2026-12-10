/**
 * Simple Domain — Tarjeta de Resultado de Análisis O(1) para ModelFilesBrowser
 */

import React, { useState } from 'react';
import { Cpu } from 'lucide-react';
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
    <div className="bg-[#171a22] border border-[#b83244]/40 rounded-2xl p-4 space-y-3 text-xs font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[10px] uppercase text-[#e05264] font-semibold tracking-wider">
            {analysis.classification}
          </span>
          <h3 className="text-sm font-semibold font-mono text-white">{analysis.targetPath}</h3>
        </div>
        <span className="text-gray-300 font-mono">
          {analysis.shardsCount} archivo(s) ·{' '}
          {((analysis.totalBytes || 0) / 1024 ** 3).toFixed(2)} GB
        </span>
      </div>

      {analysis.archMeta && (
        <p className="text-gray-400 font-mono">
          arch={analysis.archMeta.modelType} · d_model={analysis.archMeta.hiddenSize} · capas=
          {analysis.archMeta.numLayers} · vocab={analysis.archMeta.vocabSize}
        </p>
      )}

      {analysis.warnings && analysis.warnings.length > 0 && (
        <p className="text-gray-300 bg-[#0d0e11] p-3 rounded-xl border border-white/10">
          {analysis.warnings[0]}
        </p>
      )}

      {analysis.classification !== 'RELIC_BINARY' && analysis.targetPath && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <select
            value={quant}
            onChange={(e) => setQuant(e.target.value as 'q4_0_4x4' | 'int8_row')}
            className="bg-[#0d0e11] border border-white/10 focus:border-[#b83244] rounded-xl px-3 py-2 text-xs font-mono text-gray-200 outline-none"
          >
            <option value="q4_0_4x4">Q4_0_4X4 + FWHT (Compacto SIMD)</option>
            <option value="int8_row">INT8_ROW (Máxima Precisión)</option>
          </select>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onConvertTarget(analysis.targetPath!, quant, quant === 'q4_0_4x4')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] disabled:opacity-50 text-white font-medium transition-all duration-200 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Convertir a .relic</span>
          </button>
        </div>
      )}
    </div>
  );
};
