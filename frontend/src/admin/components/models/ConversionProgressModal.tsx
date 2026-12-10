/**
 * Simple Domain — Modal / Pantalla de Carga de Descarga (Paso 1) y Conversión a .relic (Paso 2)
 * Incluye telemetría en vivo, cancelación segura (.part / SIGTERM) y diagnóstico rico de errores.
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Loader2,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import { ModelJobSnapshot } from '../../../types/models';

interface ConversionProgressModalProps {
  job: ModelJobSnapshot | null;
  onCancel: () => void;
  onClose: () => void;
}

export const ConversionProgressModal: React.FC<ConversionProgressModalProps> = ({
  job,
  onCancel,
  onClose,
}) => {
  const [showLogs, setShowLogs] = useState<boolean>(false);
  if (!job) return null;

  const isRunning = job.status === 'running';
  const isCompleted = job.status === 'completed';
  const isFailed = job.status === 'failed';
  const isCancelled = job.status === 'cancelled';
  const isConvert = job.type === 'convert';

  const dlMB = (job.bytesDownloaded / (1024 * 1024)).toFixed(1);
  const totMB = (job.totalBytes / (1024 * 1024)).toFixed(1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="relic-job-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 font-sans"
    >
      <div className="w-full max-w-xl bg-[#14161c] border border-white/10 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-[#9e2a3b]/15 border border-[#b83244]/30 shrink-0">
              {isRunning ? (
                <Loader2 className="w-5 h-5 text-[#e05264] animate-spin" />
              ) : isCompleted ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : isCancelled ? (
                <AlertTriangle className="w-5 h-5 text-amber-300" />
              ) : (
                <XCircle className="w-5 h-5 text-[#e05264]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="relic-job-modal-title" className="text-base sm:text-lg font-semibold text-white tracking-tight truncate">
                {isConvert ? 'Paso 2 · Conversión a Formato .relic' : 'Paso 1 · Descarga Local a Staging'}
              </h2>
              <p className="text-xs font-mono text-gray-400 truncate">{job.meta.stagingId || job.meta.source || job.id}</p>
            </div>
          </div>

          {!isRunning && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana de estado"
              className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b83244]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-200 font-medium flex items-center gap-1.5 truncate pr-2">
              {isConvert ? <Cpu className="w-3.5 h-3.5 text-[#e05264] shrink-0" /> : <Download className="w-3.5 h-3.5 text-[#e05264] shrink-0" />}
              <span className="truncate">{job.detail}</span>
            </span>
            <span className="text-[#e05264] font-mono font-semibold shrink-0">{job.pct}%</span>
          </div>

          <div className="w-full h-2.5 bg-[#0d0e11] rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-300 motion-reduce:transition-none ${
                isFailed ? 'bg-red-700' : isCompleted ? 'bg-emerald-400' : 'bg-gradient-to-r from-[#7a1e2c] via-[#9e2a3b] to-[#b83244]'
              }`}
              style={{ width: `${Math.max(3, Math.min(100, job.pct))}%` }}
            />
          </div>

          {!isConvert && job.totalBytes > 0 && (
            <div className="flex items-center justify-between text-xs font-mono text-gray-400 pt-0.5">
              <span>Transferido: <strong className="text-gray-200">{dlMB} MB</strong> / {totMB} MB</span>
              {job.speedMBps > 0 && <span>{job.speedMBps} MB/s · HTTP Range (.part activo)</span>}
            </div>
          )}

          {isConvert && isRunning && (
            <p className="text-xs text-gray-400">
              Streaming capa por capa (&lt; 1.8 GB RAM) · Escritura atómica verificada hacia <code className="font-mono text-gray-200">models/catalog/</code>
            </p>
          )}
        </div>

        {job.error && (
          <div className={`p-3.5 rounded-2xl border space-y-1.5 text-xs ${isCancelled ? 'bg-[#1a1d24] border-white/10 text-gray-200' : 'bg-[#9e2a3b]/15 border-[#b83244]/40 text-[#f28b99]'}`}>
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>{job.error.title}</span>
              <span className="px-2 py-0.5 rounded-full bg-black/40 text-[10px] font-mono">{job.error.code}</span>
            </div>
            <p className="text-xs leading-relaxed opacity-95 select-text">{job.error.message}</p>
            {job.error.hint && (
              <p className="text-xs text-gray-300 pt-1.5 border-t border-white/10">
                <strong className="text-white">Sugerencia:</strong> {job.error.hint}
              </p>
            )}
          </div>
        )}

        {job.logs.length > 0 && (
          <div className="border border-white/10 rounded-xl overflow-hidden bg-[#0d0e11]">
            <button
              type="button"
              onClick={() => setShowLogs((prev) => !prev)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-xs text-gray-400 hover:text-gray-200 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-[#e05264]" />
                <span>Registro técnico ({job.logs.length} líneas)</span>
              </span>
              {showLogs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showLogs && (
              <pre className="px-3.5 py-2.5 max-h-40 overflow-y-auto font-mono text-[10px] text-gray-300 leading-relaxed border-t border-white/10 whitespace-pre-wrap select-text">
                {job.logs.join('\n')}
              </pre>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          {isRunning ? (
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2 rounded-full bg-[#9e2a3b]/20 hover:bg-[#9e2a3b] border border-[#b83244]/50 text-white text-xs font-medium transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b83244]"
            >
              {isConvert ? 'Cancelar Conversión' : 'Pausar / Guardar .part'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white text-xs font-medium transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Continuar
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConversionProgressModal;
