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
    <div className="p-4 rounded-2xl bg-canvas border border-accent/40 space-y-2.5 font-sans">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 truncate pr-2">
          {isRunning && <Loader2 className="w-3.5 h-3.5 text-accent-soft animate-spin shrink-0" />}
          <span className="font-semibold text-white text-xs">
            {job.type === 'download' ? 'Descargando modelo' : 'Convirtiendo a .relic'}
          </span>
          <span className="text-gray-400 font-mono text-[11px] truncate max-w-[200px] sm:max-w-[320px]">
            {job.meta?.stagingId || job.meta?.source || ''}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-accent-soft font-mono font-semibold text-xs">{job.pct}%</span>
          {isRunning && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1 rounded-full bg-accent-muted/20 hover:bg-accent-muted text-danger-soft hover:text-white transition-colors cursor-pointer"
              title="Cancelar descarga"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="w-full h-2 bg-surface rounded-full overflow-hidden border border-white/10">
        <div
          className="h-full bg-gradient-to-r from-accent-muted via-accent-muted to-accent transition-all duration-300"
          style={{ width: `${Math.max(3, Math.min(100, job.pct))}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-gray-400 pt-0.5">
        <span>Progreso: <strong className="text-gray-200">{dlMB} MB</strong> / {totMB} MB</span>
        {job.speedMBps > 0 && <span>Velocidad: <strong className="text-accent-soft">{job.speedMBps} MB/s</strong></span>}
        {remainingSec > 0 && isRunning && (
          <span className="text-gray-300">Tiempo estimado: <strong className="text-white">{timeText}</strong></span>
        )}
      </div>
    </div>
  );
};
