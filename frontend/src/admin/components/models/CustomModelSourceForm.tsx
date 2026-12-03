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
      className="bg-[#0b0d14] border border-[#232738] rounded-xl p-4 sm:p-5 space-y-3"
    >
      <div>
        <h2
          id="custom-download-heading"
          className="font-tech text-base font-bold text-white uppercase tracking-wider flex items-center gap-2"
        >
          <GitBranch className="w-4 h-4 text-cyber-red" />
          <span>Importar Modelo Propio (Hugging Face / Git Clone)</span>
        </h2>
        <p className="text-xs text-gray-400 mt-0.5">
          Consulta primero los detalles del modelo en Hugging Face antes de confirmar la descarga a <code>models/&lt;id&gt;/source/</code>.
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
          className="flex-1 bg-[#111420] border border-[#2a2f45] focus:border-cyber-red rounded-lg px-3.5 py-2.5 text-xs font-mono text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-cyber-red select-text"
        />
        <button
          type="submit"
          disabled={!source.trim() || isBusy || isInspecting}
          className="px-4 py-2.5 rounded-lg bg-[#161926] hover:bg-cyber-red border border-[#2d334a] hover:border-cyber-red disabled:opacity-50 text-white text-xs font-mono font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shrink-0"
        >
          {isInspecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>{isInspecting ? 'Consultando...' : 'Consultar'}</span>
        </button>
      </form>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <label
          htmlFor="custom-model-hf-token"
          className="text-[11px] font-mono text-gray-400 flex items-center gap-1.5 shrink-0"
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
            className="w-full bg-[#111420] border border-[#2a2f45] focus:border-amber-400/70 rounded-lg pl-3 pr-9 py-2 text-xs font-mono text-white placeholder-gray-500 focus:outline-none select-text"
          />
          <button
            type="button"
            onClick={() => setShowToken((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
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
        <div className="p-2.5 rounded-lg bg-red-950/40 border border-cyber-red/50 text-xs font-mono text-red-200">
          {inspectError}
        </div>
      )}

      {preview && preview.isHuggingFace && (
        <div className="p-3.5 rounded-xl bg-[#111420] border border-cyber-red/50 space-y-2.5 font-mono text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-cyber-red" />
                <span>{preview.repoId}</span>
              </div>
              <div className="text-[11px] text-gray-400">
                Autor: {preview.author} · Licencia: {preview.license} · Descargas: {(preview.downloads || 0).toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="p-1 text-gray-400 hover:text-white cursor-pointer"
              title="Cancelar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-gray-300 bg-[#0b0d14] border border-[#1f2436] rounded-lg p-2.5">
            <span>Tamaño pesos: <strong className="text-white">{preview.totalGB} GB</strong></span>
            <span>Archivos: <strong className="text-white">{preview.weightFilesCount}</strong></span>
            <span>Familia: <strong className="text-cyber-red">{preview.compatibility?.family}</strong></span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleConfirmDownload}
              className="px-3.5 py-1.5 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Confirmar y Descargar</span>
            </button>
          </div>
        </div>
      )}

      {preview && !preview.isHuggingFace && (
        <div className="p-3 rounded-xl bg-[#111420] border border-[#2b3148] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-gray-300">
          <span>{preview.message}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleConfirmDownload}
              className="px-3 py-1 rounded bg-cyber-red hover:bg-cyber-red-bright text-white font-bold cursor-pointer"
            >
              Descargar de todos modos
            </button>
          </div>
        </div>
      )}

      <div className="flex items-start gap-2 text-[11px] text-gray-400 bg-[#10131e] border border-[#1d2233] rounded-lg p-2.5">
        <Info className="w-4 h-4 text-cyber-red shrink-0 mt-0.5" />
        <p className="leading-relaxed font-sans">
          <strong className="text-gray-200">Compatibilidad verificada:</strong> Pesos{' '}
          <code className="text-gray-200">Safetensors</code>, PyTorch{' '}
          <code className="text-gray-200">pytorch_model.bin</code>, contenedores{' '}
          <code className="text-gray-200">.gguf</code> y archivos{' '}
          <code className="text-gray-200">.relic</code> para arquitecturas Qwen2, Llama y Mistral.
        </p>
      </div>
    </section>
  );
};

export default CustomModelSourceForm;
