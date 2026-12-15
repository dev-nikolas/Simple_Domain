import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

export type DialogSize = 'sm' | 'md' | 'lg';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  footer?: React.ReactNode;
  size?: DialogSize;
  closeDisabled?: boolean;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<DialogSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  title,
  description,
  footer,
  size = 'md',
  closeDisabled = false,
  children,
}) => {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !closeDisabled) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, closeDisabled]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !closeDisabled) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={`w-full ${SIZE_CLASSES[size]} rounded-card bg-relic-surface-1 border border-relic-border-strong p-6 space-y-4 text-relic-text`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-relic-text">
              {title}
            </h2>
            {description && (
              <p id={descId} className="text-sm text-relic-muted">
                {description}
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            iconOnly
            size="sm"
            disabled={closeDisabled}
            onClick={onClose}
            aria-label="Cerrar diálogo"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="text-sm text-relic-text">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-relic-border">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
