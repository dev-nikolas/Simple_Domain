import React, { useEffect, useState } from 'react';
import { AlertTriangle, Layers, Sliders } from 'lucide-react';
import { fetchRuntimeResourceState, updateFormatPolicy } from '../../services/storageApi';
import type { FormatPolicy, RuntimeResourceLimitsState } from '../../types/runtimeBudget';

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FormatPolicyAndLimitsCard: React.FC = () => {
  const [policy, setPolicy] = useState<FormatPolicy>('gguf_direct');
  const [limits, setLimits] = useState<RuntimeResourceLimitsState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await fetchRuntimeResourceState();
      setPolicy(res.formatPolicy);
      setLimits(res.runtimeLimits);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer estado de runtime');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSelectPolicy = async (next: FormatPolicy) => {
    setSaving(true);
    setError(null);
    try {
      await updateFormatPolicy(next);
      setPolicy(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando política');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-accent-soft" />
          <h3 className="text-sm font-semibold text-white">Política de Formato Dual y Límites del Runtime</h3>
        </div>
        {limits && (
          <span className="px-2.5 py-0.5 rounded-full bg-canvas border border-white/10 text-[11px] font-mono text-emerald-300">
            active_format: {limits.active_format}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSelectPolicy('gguf_direct')}
          className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
            policy === 'gguf_direct'
              ? 'bg-accent-muted/20 border-accent-muted text-white'
              : 'bg-canvas border-white/10 text-gray-400 hover:text-white'
          }`}
        >
          <div className="text-xs font-semibold">GGUF directo vía mmap</div>
          <div className="text-[11px] opacity-80 mt-0.5">Carga inmediata sin conversión obligatoria para evaluación rápida.</div>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSelectPolicy('relic_optimized')}
          className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
            policy === 'relic_optimized'
              ? 'bg-accent-muted/20 border-accent-muted text-white'
              : 'bg-canvas border-white/10 text-gray-400 hover:text-white'
          }`}
        >
          <div className="text-xs font-semibold">.relic optimizado (Q4_0_4x4 / TL2)</div>
          <div className="text-[11px] opacity-80 mt-0.5">Empaquetado nativo para cargas recurrentes y menor huella de memoria.</div>
        </button>
      </div>

      {error && <div className="text-xs text-red-300">{error}</div>}

      {limits && (
        <div className="space-y-3 pt-2 border-t border-white/10">
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-300">
            <Sliders className="w-3.5 h-3.5 text-accent-soft" />
            <span>Estado aplicado: Deseado (desired) vs Efectivo (effective)</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl bg-canvas border border-white/10 p-3">
              <div className="text-gray-400">Hilos (desired → effective)</div>
              <div className="font-mono text-white mt-0.5">
                {limits.desired.max_inference_threads} → {limits.effective.threads_effective}
              </div>
            </div>
            <div className="rounded-xl bg-canvas border border-white/10 p-3">
              <div className="text-gray-400">Contexto efectivo</div>
              <div className="font-mono text-white mt-0.5">
                {limits.desired.max_context_tokens} → {limits.effective.context_effective}
              </div>
            </div>
            <div className="rounded-xl bg-canvas border border-white/10 p-3">
              <div className="text-gray-400">model_mapped_bytes</div>
              <div className="font-mono text-emerald-300 mt-0.5">{formatMb(limits.effective.model_mapped_bytes)}</div>
            </div>
            <div className="rounded-xl bg-canvas border border-white/10 p-3">
              <div className="text-gray-400">kv_bytes_reserved</div>
              <div className="font-mono text-sky-300 mt-0.5">{formatMb(limits.effective.kv_bytes_reserved)}</div>
            </div>
          </div>

          {(limits.partial_limits || limits.limit_reasons.length > 0) && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Límites parciales aplicados: <code className="font-mono">{limits.limit_reasons.join(', ')}</code>
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
