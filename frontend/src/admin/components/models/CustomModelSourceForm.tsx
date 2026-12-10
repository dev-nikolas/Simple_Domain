/**
 * Simple Domain — Formulario de Descarga Personalizada (Previsualización Hugging Face + Confirmación)
 */

import React, { useState } from 'react';
import { CheckCircle2, Download, Eye, EyeOff, GitBranch, Info, KeyRound, Loader2, Search, X } from 'lucide-react';
import { HfModelPreview, inspectHuggingFaceSource } from '../../../services/modelsApi';
import { ModelJobSnapshot } from '../../../types/models';
import { ModelJobInlineProgress } from './ModelJobInlineProgress';

interface CustomModelSourceFormProps {
  isBusy: boolean;
  onSubmitSource: (source: string, hfToken?: string) => void;
  activeJob?: ModelJobSnapshot | null;
  onCancelJob?: () => void;
}

export const CustomModelSourceForm: React.FC<CustomModelSourceFormProps> = ({
  isBusy,
  onSubmitSource,
  activeJob = null,
  onCancelJob,
}) => {
  const [source, setSource] = useState<string>('');
  const [hfToken, setHfToken] = useState<string>('');
  const [showToken, setShowToken] = useState<boolean>(false);
  const [isInspecting, setIsInspecting] = useState<boolean>(false);
  const [preview, setPreview] = useState<HfModelPreview | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = source.trim();
    if (!trimmed || isBusy || isInspecting) return;
    setIsInspecting(true);
    setInspectError(null);
    setPreview(null);
    try {
      const info = await inspectHuggingFaceSource(trimmed, hfToken.trim() || undefined);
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
    onSubmitSource(trimmed, hfToken.trim() || undefined);
    setPreview(null);
    setSource('');
  };

  return (
    <section
      aria-labelledby="custom-download-heading"
      className="bg-surface border border-white/10 rounded-2xl p-5 space-y-4 font-sans transition-all duration-200"
    >
      <div>
        <h2
          id="custom-download-heading"
          className="text-base font-semibold text-white tracking-tight flex items-center gap-2"
        >
          <GitBranch className="w-4 h-4 text-accent-soft" />
          <span>Importar Modelo Propio (Hugging Face / Git Clone)</span>
        </h2>
        <p className="text-xs text-gray-400 mt-1">
          Consulta primero los detalles del modelo en Hugging Face antes de confirmar la descarga a <code className="font-mono text-gray-300">models/&lt;id&gt;/source/</code>.
        </p>
      </div>

      <form onSubmit={handleInspect} className="flex flex-col sm:flex-row gap-2.5">
        <label htmlFor="custom-model-repo-input" className="sr-only">
          Repositorio Hugging Face o comando git clone
        </label>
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
          className="flex-1 bg-canvas border border-white/10 focus:border-accent rounded-xl px-3.5 py-2.5 text-xs font-mono text-white placeholder-gray-500 focus:outline-none transition-colors select-text"
        />
        <button
          type="submit"
          disabled={!source.trim() || isBusy || isInspecting}
          className="px-5 py-2.5 rounded-full bg-accent-muted hover:bg-accent disabled:opacity-50 text-white text-xs font-medium transition-all duration-200 cursor-pointer inline-flex items-center justify-center gap-2 shrink-0"
        >
          {isInspecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>{isInspecting ? 'Consultando...' : 'Consultar'}</span>
        </button>
      </form>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <label
          htmlFor="custom-model-hf-token"
          className="text-xs text-gray-400 flex items-center gap-1.5 shrink-0"
        >
          <KeyRound className="w-3.5 h-3.5 text-amber-400" />
          <span>Token HF (opcional):</span>
        </label>
        <div className="relative flex-1">
          <input
            id="custom-model-hf-token"
            type={showToken ? 'text' : 'password'}
            value={hfToken}
            onChange={(e) => {
              setHfToken(e.target.value);
              if (inspectError) setInspectError(null);
            }}
            placeholder="hf_... (necesario si el repositorio es privado o gated)"
            className="w-full bg-canvas border border-white/10 focus:border-accent rounded-xl pl-3.5 pr-9 py-2 text-xs font-mono text-white placeholder-gray-500 focus:outline-none transition-colors select-text"
          />
          <button
            type="button"
            onClick={() => setShowToken((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
            title={showToken ? 'Ocultar token' : 'Mostrar token'}
          >
            {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {activeJob && activeJob.status === 'running' && (
        <ModelJobInlineProgress job={activeJob} onCancel={onCancelJob} />
      )}

      {inspectError && (
        <div className="p-3 rounded-2xl bg-accent-muted/15 border border-accent/40 text-xs text-danger-soft">
          {inspectError}
        </div>
      )}

      {preview && preview.isHuggingFace && (
        <div className="p-4 rounded-2xl bg-surface-raised border border-accent/40 space-y-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-semibold font-mono text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-accent-soft" />
                <span>{preview.repoId}</span>
              </div>
              <div className="text-xs text-gray-400 mt-0.5">
                Autor: {preview.author} · Licencia: {preview.license} · Descargas: <span className="font-mono">{(preview.downloads || 0).toLocaleString()}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/5 cursor-pointer"
              title="Cancelar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-mono text-gray-300 bg-canvas border border-white/10 rounded-xl p-3">
            <span>Tamaño pesos: <strong className="text-white">{preview.totalGB} GB</strong></span>
            <span>Archivos: <strong className="text-white">{preview.weightFilesCount}</strong></span>
            <span>Familia: <strong className="text-accent-soft">{preview.compatibility?.family}</strong></span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="px-4 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium cursor-pointer transition-all duration-200"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleConfirmDownload}
              className="px-4 py-1.5 rounded-full bg-accent-muted hover:bg-accent text-white font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all duration-200"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Confirmar y Descargar</span>
            </button>
          </div>
        </div>
      )}

      {preview && !preview.isHuggingFace && (
        <div className="p-3.5 rounded-2xl bg-surface-raised border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-300">
          <span>{preview.message}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="px-3.5 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleConfirmDownload}
              className="px-4 py-1.5 rounded-full bg-accent-muted hover:bg-accent text-white font-medium cursor-pointer"
            >
              Descargar de todos modos
            </button>
          </div>
        </div>
      )}

      <div className="flex items-start gap-2.5 text-xs text-gray-400 bg-canvas border border-white/10 rounded-xl p-3">
        <Info className="w-4 h-4 text-accent-soft shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-gray-200">Compatibilidad verificada:</strong> Pesos{' '}
          <code className="font-mono text-gray-200">Safetensors</code>, PyTorch{' '}
          <code className="font-mono text-gray-200">pytorch_model.bin</code>, contenedores{' '}
          <code className="font-mono text-gray-200">.gguf</code> y archivos{' '}
          <code className="font-mono text-gray-200">.relic</code> para arquitecturas Qwen2, Llama y Mistral.
        </p>
      </div>
    </section>
  );
};

export default CustomModelSourceForm;
