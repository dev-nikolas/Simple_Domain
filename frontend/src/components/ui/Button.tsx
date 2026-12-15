import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'dangerSolid' | 'ghost';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconOnly?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg font-semibold border border-transparent',
  secondary:
    'bg-relic-surface-2 hover:bg-relic-surface-hover text-relic-text font-medium border border-relic-border hover:border-relic-border-strong',
  danger:
    'bg-transparent hover:bg-relic-danger-subtle text-relic-danger font-medium border border-relic-danger',
  dangerSolid:
    'bg-relic-danger hover:opacity-90 text-relic-danger-fg font-semibold border border-transparent',
  ghost:
    'bg-transparent hover:bg-relic-surface-2 text-relic-muted hover:text-relic-text font-medium border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-sm gap-2',
  md: 'min-h-[40px] px-4 py-2 text-sm gap-2',
};

const ICON_ONLY_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] min-w-[36px] p-2',
  md: 'min-h-[40px] min-w-[40px] p-2.5',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'sm',
      loading = false,
      iconOnly = false,
      disabled = false,
      type = 'button',
      className = '',
      children,
      ...rest
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;
    const sizeCls = iconOnly ? ICON_ONLY_CLASSES[size] : SIZE_CLASSES[size];

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`inline-flex items-center justify-center rounded-control whitespace-nowrap transition-colors duration-base ease-standard cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg disabled:opacity-45 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${sizeCls} ${className}`}
        {...rest}
      >
        {loading && <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />}
        {children}
      </button>
    );
  },
);

Button.displayName = 'Button';
