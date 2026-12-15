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
          <Layers className="w-4 h-4 text-relic-muted" />
          <h3 className="text-sm font-semibold text-white">Política de Formato Dual y Límites del Runtime</h3>
        </div>
        {limits && (
          <span className="px-3 py-0.5 rounded-full bg-canvas border border-line-subtle text-xs font-medium text-emerald-300">
            Formato activo: {limits.active_format === 'relic' ? 'Optimizado' : 'Directo'}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSelectPolicy('gguf_direct')}
          className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
            policy === 'gguf_direct'
              ? 'bg-relic-surface-2 border-relic-border text-white'
              : 'bg-canvas border-line-subtle text-ink-secondary hover:text-ink-primary'
          }`}
        >
          <div className="text-xs font-semibold">Carga directa sin conversión</div>
          <div className="text-xs opacity-80 mt-0.5">Carga inmediata para evaluar modelos nuevos al instante.</div>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSelectPolicy('relic_optimized')}
          className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
            policy === 'relic_optimized'
              ? 'bg-relic-surface-2 border-relic-border text-white'
              : 'bg-canvas border-line-subtle text-ink-secondary hover:text-ink-primary'
          }`}
        >
          <div className="text-xs font-semibold">Modo optimizado para CPU</div>
          <div className="text-xs opacity-80 mt-0.5">Menor consumo de memoria y mayor velocidad en uso continuo.</div>
        </button>
      </div>

      {error && <div className="text-xs text-red-300">{error}</div>}

      {limits && (
        <div className="space-y-3 pt-2 border-t border-line-subtle">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
            <Sliders className="w-3.5 h-3.5 text-relic-muted" />
            <span>Recursos asignados y en uso</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl bg-canvas border border-line-subtle p-3">
              <div className="text-ink-secondary">Hilos de procesamiento</div>
              <div className="font-medium tabular-nums text-ink-primary mt-0.5">
                {limits.desired.max_inference_threads} → {limits.effective.threads_effective}
              </div>
            </div>
            <div className="rounded-xl bg-canvas border border-line-subtle p-3">
              <div className="text-ink-secondary">Ventana de contexto</div>
              <div className="font-medium tabular-nums text-ink-primary mt-0.5">
                {limits.desired.max_context_tokens} → {limits.effective.context_effective}
              </div>
            </div>
            <div className="rounded-xl bg-canvas border border-line-subtle p-3">
              <div className="text-ink-secondary">Memoria del modelo</div>
              <div className="font-medium tabular-nums text-emerald-300 mt-0.5">{formatMb(limits.effective.model_mapped_bytes)}</div>
            </div>
            <div className="rounded-xl bg-canvas border border-line-subtle p-3">
              <div className="text-ink-secondary">Memoria de conversación</div>
              <div className="font-medium tabular-nums text-sky-300 mt-0.5">{formatMb(limits.effective.kv_bytes_reserved)}</div>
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
