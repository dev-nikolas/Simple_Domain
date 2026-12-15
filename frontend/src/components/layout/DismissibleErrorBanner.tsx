import React from 'react';
import { AlertCircle, X } from 'lucide-react';

interface DismissibleErrorBannerProps {
  message: string | null | undefined;
  onDismiss: () => void;
}

export const DismissibleErrorBanner: React.FC<DismissibleErrorBannerProps> = ({
  message,
  onDismiss,
}) => {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="w-full bg-relic-danger-subtle border-b border-relic-danger/40 px-4 py-2.5 text-xs font-sans text-relic-danger flex items-center justify-between gap-3 z-20 shrink-0"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertCircle className="w-4 h-4 text-relic-muted shrink-0" />
        <span className="truncate">{message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar alerta de error"
        className="p-1 rounded-control text-relic-danger hover:text-relic-text hover:bg-relic-surface-hover transition-colors cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export default DismissibleErrorBanner;
