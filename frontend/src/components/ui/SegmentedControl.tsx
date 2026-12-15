import React from 'react';

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  equalWidth?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  equalWidth = true,
  className = '',
}: SegmentedControlProps<T>): React.ReactElement {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className={`inline-flex items-center p-1 rounded-control bg-relic-bg border border-relic-border gap-1 ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        const isOptDisabled = disabled || Boolean(opt.disabled);

        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={isOptDisabled}
            onClick={() => onChange(opt.value)}
            className={`min-h-[36px] px-3 py-1.5 rounded-control text-xs font-medium whitespace-nowrap transition-colors duration-base ease-standard cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent disabled:opacity-45 disabled:cursor-not-allowed ${
              equalWidth ? 'flex-1 text-center' : ''
            } ${
              isSelected
                ? 'bg-relic-surface-2 text-relic-text'
                : 'bg-transparent text-relic-muted hover:text-relic-text hover:bg-relic-surface-1'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
