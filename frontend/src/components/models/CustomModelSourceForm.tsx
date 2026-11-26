/**
 * Simple Domain — Formulario de Descarga Personalizada (Hugging Face ID, URL o git clone)
 */

import React, { useState } from 'react';
import { Download, GitBranch, Info } from 'lucide-react';

interface CustomModelSourceFormProps {
  isBusy: boolean;
  onSubmitSource: (source: string) => void;
}

export const CustomModelSourceForm: React.FC<CustomModelSourceFormProps> = ({
  isBusy,
  onSubmitSource,
}) => {
  const [source, setSource] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = source.trim();
    if (!trimmed || isBusy) return;
    onSubmitSource(trimmed);
    setSource('');
  };

  return (
    <section
      aria-labelledby="custom-download-heading"
      className="bg-[#0b0d14] border border-[#232738] rounded-xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2
            id="custom-download-heading"
            className="font-tech text-base font-bold text-white uppercase tracking-wider flex items-center gap-2"
          >
            <GitBranch className="w-4 h-4 text-cyber-red" />
            <span>Importar Modelo Propio (Hugging Face / Git Clone)</span>
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Descarga primero en <code>models/staging/</code> (ruta local relativa) y luego elige cómo convertirlo en el Paso 2.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <label htmlFor="custom-model-repo-input" className="sr-only">
          Repositorio Hugging Face o comando git clone
        </label>
        <input
          id="custom-model-repo-input"
          type="text"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Ej: git clone https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct o meta-llama/Llama-3.2-1B-Instruct"
          className="flex-1 bg-[#111420] border border-[#2a2f45] focus:border-cyber-red rounded-lg px-3.5 py-2.5 text-xs font-mono text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-cyber-red select-text"
        />
        <button
          type="submit"
          disabled={!source.trim() || isBusy}
          className="px-4 py-2.5 rounded-lg bg-cyber-red hover:bg-cyber-red-bright disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-mono font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Download className="w-4 h-4" />
          <span>Paso 1: Descargar Modelo</span>
        </button>
      </form>

      <div className="flex items-start gap-2 text-[11px] text-gray-400 bg-[#10131e] border border-[#1d2233] rounded-lg p-2.5">
        <Info className="w-4 h-4 text-cyber-red shrink-0 mt-0.5" />
        <p className="leading-relaxed font-sans">
          <strong className="text-gray-200">Compatibilidad verificada:</strong> Pesos{' '}
          <code className="text-gray-200">Safetensors</code>, PyTorch{' '}
          <code className="text-gray-200">pytorch_model.bin</code>, contenedores{' '}
          <code className="text-gray-200">.gguf</code> (<code>F32</code>, <code>F16</code>,{' '}
          <code>BF16</code>, <code>Q8_0</code>, <code>Q4_0</code>) y archivos{' '}
          <code className="text-gray-200">.relic</code> directos para arquitecturas estilo Qwen2, Llama y Mistral.
        </p>
      </div>
    </section>
  );
};

export default CustomModelSourceForm;
