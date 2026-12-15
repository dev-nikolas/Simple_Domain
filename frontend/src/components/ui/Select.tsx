import React, { useId } from 'react';
import { AlertCircle, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options?: SelectOption[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, hint, error, options, id, className = '', disabled = false, children, ...rest }, ref) => {
    const autoId = useId();
    const selectId = id || autoId;
    const messageId = `${selectId}-msg`;
    const hasError = Boolean(error);

    return (
      <div className="space-y-1">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-xs font-medium text-relic-muted"
          >
            {label}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            aria-invalid={hasError || undefined}
            aria-describedby={hasError || hint ? messageId : undefined}
            className={`w-full min-h-[36px] appearance-none rounded-control bg-relic-surface-2 text-sm text-relic-text border pl-3 pr-9 py-2 transition-colors duration-base ease-standard cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent disabled:opacity-45 disabled:cursor-not-allowed ${
              hasError
                ? 'border-relic-danger'
                : 'border-relic-border hover:border-relic-border-strong'
            } ${className}`}
            {...rest}
          >
            {options
              ? options.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-relic-muted"
            aria-hidden="true"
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

Select.displayName = 'Select';
