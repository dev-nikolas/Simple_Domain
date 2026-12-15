import React, { useId } from 'react';
import { AlertCircle } from 'lucide-react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leadingIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, leadingIcon, id, className = '', disabled = false, ...rest }, ref) => {
    const autoId = useId();
    const inputId = id || autoId;
    const messageId = `${inputId}-msg`;
    const hasError = Boolean(error);

    return (
      <div className="space-y-1">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-relic-muted"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leadingIcon && (
            <span
              className="pointer-events-none absolute left-3 text-relic-muted flex items-center"
              aria-hidden="true"
            >
              {leadingIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            disabled={disabled}
            aria-invalid={hasError || undefined}
            aria-describedby={hasError || hint ? messageId : undefined}
            className={`w-full min-h-[36px] rounded-control bg-relic-surface-2 text-sm text-relic-text placeholder:text-relic-muted border transition-colors duration-base ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent disabled:opacity-45 disabled:cursor-not-allowed ${
              leadingIcon ? 'pl-9 pr-3' : 'px-3'
            } py-2 ${
              hasError
                ? 'border-relic-danger'
                : 'border-relic-border hover:border-relic-border-strong'
            } ${className}`}
            {...rest}
          />
        </div>
        {hasError ? (
          <p id={messageId} role="alert" className="flex items-center gap-1.5 text-xs text-relic-danger">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p id={messageId} className="text-xs text-relic-muted">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

Input.displayName = 'Input';
