import React, { useState } from 'react';
import { Cpu, Gauge } from 'lucide-react';
import type { HardwareTier5 } from '../../types/runtimeBudget';

interface TierProfileSpec {
  id: HardwareTier5;
  label: string;
  ramRange: string;
  recommendedQuant: string;
  recommendedContext: number;
  recommendedFormat: string;
  kvMultiplierMb: number;
}

const TIERS: TierProfileSpec[] = [
  { id: 'baja', label: 'Baja', ramRange: '4 GB RAM', recommendedQuant: 'q4_0_4x4', recommendedContext: 1024, recommendedFormat: 'GGUF directo (mmap)', kvMultiplierMb: 48 },
  { id: 'media-baja', label: 'Media-Baja', ramRange: '8 GB RAM', recommendedQuant: 'q4_0_4x4', recommendedContext: 2048, recommendedFormat: 'GGUF directo (mmap)', kvMultiplierMb: 96 },
  { id: 'media', label: 'Media', ramRange: '16 GB RAM', recommendedQuant: 'q4_0_4x4 / int8_row', recommendedContext: 4096, recommendedFormat: '.relic optimizado', kvMultiplierMb: 192 },
  { id: 'media-alta', label: 'Media-Alta', ramRange: '32 GB RAM', recommendedQuant: 'int8_row', recommendedContext: 4096, recommendedFormat: '.relic optimizado', kvMultiplierMb: 256 },
  { id: 'alta', label: 'Alta', ramRange: '48+ GB RAM', recommendedQuant: 'int8_row / BF16', recommendedContext: 8192, recommendedFormat: '.relic optimizado', kvMultiplierMb: 512 },
];

const MODEL_SIZES = [
  { label: '0.5B', mb: 320 },
  { label: '1B', mb: 780 },
  { label: '1.5B', mb: 1050 },
  { label: '3B', mb: 1850 },
  { label: '7B', mb: 4100 },
];

export const HardwareTierEstimatorCard: React.FC = () => {
  const [tierId, setTierId] = useState<HardwareTier5>('media-baja');
  const [modelIdx, setModelIdx] = useState(1);

  const tier = TIERS.find((t) => t.id === tierId) || TIERS[1];
  const model = MODEL_SIZES[modelIdx] || MODEL_SIZES[1];
  const kvMb = tier.kvMultiplierMb;
  const totalRamMb = model.mb + kvMb + 256;

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-accent-soft" />
          <h3 className="text-sm font-semibold text-white">Estimador de Consumo por Gama de Equipo</h3>
        </div>
        <span className="text-[11px] font-mono text-gray-400">{tier.ramRange}</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {TIERS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTierId(t.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
              tierId === t.id
                ? 'bg-accent-muted/25 border-accent-muted text-white'
                : 'bg-canvas border-white/10 text-gray-400 hover:text-white'
            }`}
          >
            {t.label} ({t.ramRange})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-gray-400">Tamaño de modelo:</span>
        {MODEL_SIZES.map((m, idx) => (
          <button
            key={m.label}
            type="button"
            onClick={() => setModelIdx(idx)}
            className={`px-2.5 py-1 rounded-lg text-xs font-mono border cursor-pointer ${
              modelIdx === idx
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-canvas border-white/10 text-gray-400'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl bg-canvas border border-white/10 p-3">
          <div className="text-gray-400">RAM estimada total</div>
          <div className="text-base font-mono font-semibold text-white mt-0.5">{totalRamMb} MB</div>
        </div>
        <div className="rounded-xl bg-canvas border border-white/10 p-3">
          <div className="text-gray-400">KV Cache ({tier.recommendedContext} tok)</div>
          <div className="text-base font-mono font-semibold text-sky-300 mt-0.5">{kvMb} MB</div>
        </div>
        <div className="rounded-xl bg-canvas border border-white/10 p-3">
          <div className="text-gray-400">Cuantización sugerida</div>
          <div className="text-sm font-mono font-semibold text-emerald-300 mt-0.5">{tier.recommendedQuant}</div>
        </div>
        <div className="rounded-xl bg-canvas border border-white/10 p-3">
          <div className="text-gray-400 flex items-center gap-1"><Cpu className="w-3 h-3" /><span>Formato</span></div>
          <div className="text-xs font-medium text-white mt-1">{tier.recommendedFormat}</div>
        </div>
      </div>
    </section>
  );
};
