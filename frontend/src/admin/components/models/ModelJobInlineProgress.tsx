import React from 'react';
import { Loader2, X } from 'lucide-react';
import { ModelJobSnapshot } from '../../../types/models';
import { Button, Card } from '../../../components/ui';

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
  const timeText =
    remainingSec > 60
      ? `${Math.floor(remainingSec / 60)}m ${remainingSec % 60}s restantes`
      : `${remainingSec}s restantes`;

  return (
    <Card surface={2} padding="sm" className="space-y-3 font-sans">
      <div className="flex items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-2 min-w-0">
          {isRunning && <Loader2 className="w-4 h-4 text-relic-muted animate-spin shrink-0" aria-hidden="true" />}
          <span className="font-semibold text-relic-text shrink-0">
            {job.type === 'download' ? 'Descargando modelo' : 'Convirtiendo a .relic'}
          </span>
          <span className="text-relic-muted font-mono text-xs truncate">
            {job.meta?.stagingId || job.meta?.source || ''}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-relic-text font-mono font-semibold text-xs tabular-nums">{job.pct}%</span>
          {isRunning && onCancel && (
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              onClick={onCancel}
              aria-label="Cancelar tarea"
              title="Cancelar"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      <div className="w-full h-2 bg-relic-bg rounded-badge overflow-hidden">
        <div
          className="h-full bg-relic-accent transition-all duration-slow ease-standard"
          style={{ width: `${Math.max(3, Math.min(100, job.pct))}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-relic-muted">
        <span>
          <strong className="text-relic-text">{dlMB} MB</strong> / {totMB} MB
        </span>
        {job.speedMBps > 0 && (
          <span>
            Velocidad: <strong className="text-relic-text">{job.speedMBps} MB/s</strong>
          </span>
        )}
        {remainingSec > 0 && isRunning && (
          <span>
            Restante: <strong className="text-relic-text">{timeText}</strong>
          </span>
        )}
      </div>
    </Card>
  );
};
