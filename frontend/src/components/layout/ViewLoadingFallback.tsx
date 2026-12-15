import React from 'react';

interface ViewLoadingFallbackProps {
  label?: string;
  className?: string;
}

export const ViewLoadingFallback: React.FC<ViewLoadingFallbackProps> = ({
  label = 'Cargando…',
  className = '',
}) => (
  <div className={`flex-1 min-h-0 flex items-center justify-center bg-relic-bg text-relic-muted ${className}`.trim()}>
    <div className="flex items-center gap-2 text-xs font-mono animate-pulse" role="status" aria-live="polite">
      <span className="w-1.5 h-1.5 rounded-full bg-relic-accent" />
      <span>{label}</span>
    </div>
  </div>
);

export default ViewLoadingFallback;
