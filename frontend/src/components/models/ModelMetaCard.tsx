import React from 'react';
import { Cpu, HardDrive, MemoryStick, Star, Zap } from 'lucide-react';
import { InstalledRelicModel } from '../../types/models';

export interface ModelMetaCardProps {
  model: InstalledRelicModel;
  isActive?: boolean;
  isRecommended?: boolean;
  compact?: boolean;
  onSelect?: (modelId: string) => void;
}

function estimateRamGb(sizeMB: number): string {
  // Estimación conservadora: pesos en disco + overhead de runtime/KV.
  const ramMb = Math.max(sizeMB, Math.ceil(sizeMB * 1.2 + 512));
  const gb = ramMb / 1024;
  return gb >= 10 ? `${Math.round(gb)} GB` : `${gb.toFixed(1)} GB`;
}

function formatDisk(sizeMB: number): string {
  if (sizeMB >= 1024) return `${(sizeMB / 1024).toFixed(1)} GB`;
  return `${Math.round(sizeMB)} MB`;
}

export function isRecommendedModel(model: Pick<InstalledRelicModel, 'id' | 'slug' | 'displayName'>): boolean {
  const hay = `${model.id} ${model.slug} ${model.displayName}`.toLowerCase();
  return hay.includes('qwen2.5') && (hay.includes('1.5b') || hay.includes('1_5b'));
}

export const ModelMetaCard: React.FC<ModelMetaCardProps> = ({
  model,
  isActive = false,
  isRecommended = false,
  compact = false,
  onSelect,
}) => {
  const recommended = isRecommended || isRecommendedModel(model);
  const ram = estimateRamGb(model.sizeMB);
  const disk = formatDisk(model.sizeMB);

  return (
    <div
      className={`border rounded-xl bg-canvas p-3.5 ${
        isActive ? 'border-emerald-500/50' : recommended ? 'border-amber-500/30' : 'border-line-muted'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Cpu className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-400' : 'text-cyber-red'}`} />
            <span className="text-sm font-semibold text-white truncate">{model.displayName || model.id}</span>
          </div>
          {!compact && (
            <div className="mt-1 text-[11px] text-gray-500 font-mono truncate">{model.id}</div>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
          {recommended && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] bg-amber-500/20 border border-amber-500/40 text-amber-200 uppercase font-mono">
              <Star className="w-3 h-3" />
              Recomendado
            </span>
          )}
          <span
            className={`px-2 py-0.5 text-[10px] uppercase font-mono border ${
              isActive
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                : 'bg-surface-alt border-line-muted text-gray-300'
            }`}
          >
            {isActive ? 'Activo' : 'Instalado'}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono">
        <div className="bg-canvas-deep border border-line-muted rounded-lg px-2.5 py-2">
          <div className="flex items-center gap-1.5 text-gray-500 mb-0.5">
            <MemoryStick className="w-3 h-3" />
            <span>RAM requerida</span>
          </div>
          <div className="text-gray-100 font-semibold">~{ram}</div>
        </div>
        <div className="bg-canvas-deep border border-line-muted rounded-lg px-2.5 py-2">
          <div className="flex items-center gap-1.5 text-gray-500 mb-0.5">
            <HardDrive className="w-3 h-3" />
            <span>Disco</span>
          </div>
          <div className="text-gray-100 font-semibold">{disk}</div>
        </div>
        <div className="bg-canvas-deep border border-line-muted rounded-lg px-2.5 py-2 col-span-2 sm:col-span-1">
          <div className="flex items-center gap-1.5 text-gray-500 mb-0.5">
            <Zap className="w-3 h-3" />
            <span>Formato</span>
          </div>
          <div className="text-gray-100 font-semibold truncate">{model.quantLabel || 'RELIC'}</div>
        </div>
      </div>

      {onSelect && !isActive && (
        <button
          type="button"
          onClick={() => onSelect(model.id)}
          className="mt-3 w-full px-3 py-2 rounded-lg bg-surface-alt hover:bg-surface-hover border border-line-muted hover:border-cyber-red text-gray-200 text-xs font-bold cursor-pointer transition-colors"
        >
          Cargar este modelo
        </button>
      )}
    </div>
  );
};

export default ModelMetaCard;
