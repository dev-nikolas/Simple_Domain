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
import { ModelJobSnapshot } from '../../types/models';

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
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 font-mono"
    >
      <div className="w-full max-w-xl bg-[#0b0d14] border border-[#2a2f45] cut-corner-sm shadow-[0_24px_64px_rgba(0,0,0,0.95)] p-5 sm:p-6 space-y-5">
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3 border-b border-[#1f2436] pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-lg bg-[#121521] border border-cyber-red/40 shrink-0">
              {isRunning ? (
                <Loader2 className="w-5 h-5 text-cyber-red animate-spin" />
              ) : isCompleted ? (
                <CheckCircle2 className="w-5 h-5 text-white" />
              ) : isCancelled ? (
                <AlertTriangle className="w-5 h-5 text-gray-300" />
              ) : (
                <XCircle className="w-5 h-5 text-cyber-red" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="relic-job-modal-title"
                className="font-tech text-base sm:text-lg font-bold text-white uppercase tracking-wider truncate"
              >
                {isConvert
                  ? 'Paso 2 · Conversión a Formato .relic'
                  : 'Paso 1 · Descarga Local a Staging'}
              </h2>
              <p className="text-xs text-gray-400 truncate">
                {job.meta.stagingId || job.meta.source || job.id}
              </p>
            </div>
          </div>

          {!isRunning && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana de estado"
              className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Barra de progreso y etapa */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-200 font-semibold flex items-center gap-1.5 truncate pr-2">
              {isConvert ? (
                <Cpu className="w-3.5 h-3.5 text-cyber-red shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 text-cyber-red shrink-0" />
              )}
              <span className="truncate">{job.detail}</span>
            </span>
            <span className="text-cyber-red font-bold shrink-0">{job.pct}%</span>
          </div>

          <div className="w-full h-2.5 bg-[#151824] rounded-full overflow-hidden border border-[#252a3d]">
            <div
              className={`h-full transition-all duration-300 motion-reduce:transition-none ${
                isFailed
                  ? 'bg-red-700'
                  : isCompleted
                    ? 'bg-white'
                    : 'bg-gradient-to-r from-cyber-red-dark via-cyber-red to-cyber-red-bright'
              }`}
              style={{ width: `${Math.max(3, Math.min(100, job.pct))}%` }}
            />
          </div>

          {!isConvert && job.totalBytes > 0 && (
            <div className="flex items-center justify-between text-[11px] text-gray-400 pt-0.5">
              <span>
                Transferido: <strong className="text-gray-200">{dlMB} MB</strong> / {totMB} MB
              </span>
              {job.speedMBps > 0 && <span>{job.speedMBps} MB/s · HTTP Range (.part activo)</span>}
            </div>
          )}

          {isConvert && isRunning && (
            <p className="text-[11px] text-gray-400">
              Streaming capa por capa (&lt; 1.8 GB RAM) · Escritura atómica verificada hacia{' '}
              <code className="text-gray-200">models/catalog/</code>
            </p>
          )}
        </div>

        {/* Panel detallado de error cuando falla o se cancela */}
        {job.error && (
          <div
            className={`p-3.5 rounded-xl border space-y-1.5 text-xs ${
              isCancelled
                ? 'bg-[#12141e] border-[#2d334a] text-gray-200'
                : 'bg-red-950/40 border-cyber-red/60 text-red-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-bold">
              <span>{job.error.title}</span>
              <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono">
                {job.error.code}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed opacity-95 select-text">{job.error.message}</p>
            {job.error.hint && (
              <p className="text-[11px] text-gray-300 pt-1 border-t border-white/10">
                <strong className="text-white">Sugerencia:</strong> {job.error.hint}
              </p>
            )}
          </div>
        )}

        {/* Consola colapsable de logs */}
        {job.logs.length > 0 && (
          <div className="border border-[#1f2436] rounded-lg overflow-hidden bg-[#07080d]">
            <button
              type="button"
              onClick={() => setShowLogs((prev) => !prev)}
              className="w-full px-3 py-2 flex items-center justify-between text-[11px] text-gray-400 hover:text-gray-200 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-cyber-red" />
                <span>Registro técnico ({job.logs.length} líneas)</span>
              </span>
              {showLogs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showLogs && (
              <pre className="px-3 py-2 max-h-40 overflow-y-auto text-[10px] text-gray-300 leading-relaxed border-t border-[#1f2436] whitespace-pre-wrap select-text">
                {job.logs.join('\n')}
              </pre>
            )}
          </div>
        )}

        {/* Acciones */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          {isRunning ? (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-lg bg-red-950/70 hover:bg-cyber-red border border-cyber-red text-white text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-red"
            >
              {isConvert ? 'Cancelar Conversión' : 'Pausar / Guardar .part'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
