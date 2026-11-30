import React from 'react';
import { Loader2, X } from 'lucide-react';
import { ModelJobSnapshot } from '../../../types/models';

interface ModelJobInlineProgressProps {
  job: ModelJobSnapshot;
  onCancel?: () => void;
}

export const ModelJobInlineProgress: React.FC<ModelJobInlineProgressProps> = ({ job, onCancel }) => {
  const isRunning = job.status === 'running';
  const dlMB = (job.bytesDownloaded / (1024 * 1024)).toFixed(1);
  const totMB = (job.totalBytes / (1024 * 1024)).toFixed(1);
  const remainingBytes = Math.max(0, job.totalBytes - job.bytesDownloaded);
  const remainingSec = job.speedMBps > 0 ? Math.round(remainingBytes / (job.speedMBps * 1024 * 1024)) : 0;
  const timeText = remainingSec > 60
    ? `${Math.floor(remainingSec / 60)}m ${remainingSec % 60}s restantes`
    : `${remainingSec}s restantes`;

  return (
    <div className="p-3.5 rounded-xl bg-[#070910] border border-cyber-red/50 space-y-2 font-mono">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 truncate pr-2">
          {isRunning && <Loader2 className="w-3.5 h-3.5 text-cyber-red animate-spin shrink-0" />}
          <span className="font-bold text-white uppercase text-[11px] tracking-wider">
            {job.type === 'download' ? 'DESCARGANDO MODELO' : 'CONVIRTIENDO A .RELIC'}
          </span>
          <span className="text-gray-400 text-[10px] truncate max-w-[200px] sm:max-w-[320px]">
            {job.meta?.stagingId || job.meta?.source || ''}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-cyber-red font-bold text-xs">{job.pct}%</span>
          {isRunning && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1 rounded bg-red-950/60 hover:bg-cyber-red text-red-200 hover:text-white transition-colors cursor-pointer"
              title="Cancelar descarga"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="w-full h-2 bg-[#151824] rounded-full overflow-hidden border border-[#252a3d]">
        <div
          className="h-full bg-gradient-to-r from-red-800 via-cyber-red to-red-400 transition-all duration-300"
          style={{ width: `${Math.max(3, Math.min(100, job.pct))}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-400 pt-0.5">
        <span>Progreso: <strong className="text-gray-200">{dlMB} MB</strong> / {totMB} MB</span>
        {job.speedMBps > 0 && <span>Velocidad: <strong className="text-cyber-red">{job.speedMBps} MB/s</strong></span>}
        {remainingSec > 0 && isRunning && (
          <span className="text-gray-300">Tiempo estimado: <strong className="text-white">{timeText}</strong></span>
        )}
      </div>
    </div>
  );
};
