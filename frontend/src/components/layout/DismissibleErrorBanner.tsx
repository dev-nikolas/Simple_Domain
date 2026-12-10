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
      className="w-full bg-[#241115] border-b border-[#b83244]/40 px-4 py-2.5 text-xs font-sans text-red-100 flex items-center justify-between gap-3 z-20 shrink-0"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertCircle className="w-4 h-4 text-[#cf475a] shrink-0" />
        <span className="truncate">{message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar alerta de error"
        className="p-1 rounded-lg text-red-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export default DismissibleErrorBanner;
