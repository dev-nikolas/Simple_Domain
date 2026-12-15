/**
 * Simple Domain — Formulario de Descarga Personalizada (Previsualización Hugging Face + Confirmación)
 */

import React, { useState } from 'react';
import { GitBranch, Info, Loader2, Search } from 'lucide-react';
import { HfModelPreview, inspectHuggingFaceSource } from '../../../services/modelsApi';
import { ModelJobSnapshot } from '../../../types/models';
import { ModelJobInlineProgress } from './ModelJobInlineProgress';
import { CustomModelPreviewCard } from './CustomModelPreviewCard';

interface CustomModelSourceFormProps {
  isBusy: boolean;
  onSubmitSource: (source: string, hfToken?: string) => void;
  activeJob?: ModelJobSnapshot | null;
  onCancelJob?: () => void;
}

const IMPORT_STEPS = ['Consultar', 'Revisar', 'Descargar', 'Convertir a .relic', 'Listo'];
const COMPATIBLE_FORMATS = ['Safetensors', 'GGUF', '.relic', 'PyTorch'];

export const CustomModelSourceForm: React.FC<CustomModelSourceFormProps> = ({
  isBusy,
  onSubmitSource,
  activeJob = null,
  onCancelJob,
}) => {
  const [source, setSource] = useState<string>('');
  const [isInspecting, setIsInspecting] = useState<boolean>(false);
  const [preview, setPreview] = useState<HfModelPreview | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const activeStepIdx = activeJob?.status === 'running'
    ? activeJob.type === 'convert' ? 3 : 2
    : preview ? 1 : 0;

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = source.trim();
    if (!trimmed || isBusy || isInspecting) return;
    setIsInspecting(true);
    setInspectError(null);
    setPreview(null);
    try {
      const info = await inspectHuggingFaceSource(trimmed);
      setPreview(info);
    } catch (err: unknown) {
      setInspectError(err instanceof Error ? err.message : 'No se pudo consultar el enlace');
    } finally {
      setIsInspecting(false);
    }
  };

  const handleConfirmDownload = () => {
    const trimmed = source.trim();
    if (!trimmed || isBusy) return;
    onSubmitSource(trimmed);
    setPreview(null);
    setSource('');
  };

  return (
    <section
      aria-labelledby="custom-download-heading"
      className="bg-surface border border-white/10 rounded-2xl p-5 space-y-4 font-sans transition-all duration-200"
    >
      <div>
        <h2 id="custom-download-heading" className="text-base font-semibold text-white tracking-tight flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-relic-muted" />
          <span>Importar Modelo Propio (Hugging Face / Git Clone)</span>
        </h2>
        <p className="text-xs text-gray-400 mt-1">
          Consulta primero los detalles del modelo en Hugging Face antes de confirmar la descarga a{' '}
          <code className="font-mono text-gray-300">models/&lt;id&gt;/source/</code>.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {IMPORT_STEPS.map((step, idx) => {
          const done = idx < activeStepIdx;
          const current = idx === activeStepIdx;
          return (
            <div key={step} className="flex items-center gap-2 text-xs">
              <span className={`px-2.5 py-1 rounded-full border font-medium ${
                current
                  ? 'bg-relic-surface-2 border-relic-border text-ink-primary'
                  : done
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-canvas border-line-subtle text-ink-muted'
              }`}>
                <span className="font-mono mr-1">{idx + 1}.</span>{step}
              </span>
              {idx < IMPORT_STEPS.length - 1 && <span className="text-ink-muted">→</span>}
            </div>
          );
        })}
      </div>

      <form onSubmit={handleInspect} className="flex flex-col sm:flex-row gap-2.5">
        <label htmlFor="custom-model-repo-input" className="sr-only">Repositorio Hugging Face o comando git clone</label>
        <input
          id="custom-model-repo-input"
          type="text"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            if (preview) setPreview(null);
            if (inspectError) setInspectError(null);
          }}
          placeholder="Ej: Qwen/Qwen2.5-1.5B-Instruct o https://huggingface.co/meta-llama/Llama-3.2-1B-Instruct"
          className="flex-1 bg-canvas border border-line-subtle focus:border-relic-accent rounded-xl px-3.5 py-2.5 text-xs font-mono text-ink-primary placeholder-ink-muted focus:outline-none select-text"
        />
        <button
          type="submit"
          disabled={!source.trim() || isBusy || isInspecting}
          className="px-5 py-2.5 rounded-full bg-ink-primary hover:bg-white text-canvas font-semibold disabled:bg-white/5 disabled:text-ink-muted disabled:border disabled:border-line-subtle disabled:cursor-not-allowed text-xs cursor-pointer inline-flex items-center justify-center gap-2 shrink-0"
        >
          {isInspecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>{isInspecting ? 'Consultando...' : 'Consultar'}</span>
        </button>
      </form>

      {activeJob && activeJob.status === 'running' && <ModelJobInlineProgress job={activeJob} onCancel={onCancelJob} />}
      {inspectError && <div className="p-3 rounded-2xl bg-relic-danger-subtle border border-relic-danger/40 text-xs text-danger-soft">{inspectError}</div>}
      {preview && (
        <CustomModelPreviewCard
          preview={preview}
          isBusy={isBusy}
          onCancel={() => setPreview(null)}
          onConfirmDownload={handleConfirmDownload}
        />
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary bg-canvas border border-line-subtle rounded-xl p-3">
        <Info className="w-4 h-4 text-relic-muted shrink-0" />
        <span className="text-ink-primary font-medium">Compatible con:</span>
        {COMPATIBLE_FORMATS.map((fmt) => (
          <span key={fmt} className="px-2.5 py-0.5 rounded-full bg-surface border border-line-subtle font-mono text-[11px] text-ink-primary">
            {fmt}
          </span>
        ))}
      </div>
    </section>
  );
};

export default CustomModelSourceForm;
