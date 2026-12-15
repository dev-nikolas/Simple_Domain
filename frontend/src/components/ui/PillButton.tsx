import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

interface PillButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLS: Record<ButtonVariant, string> = {
  primary: 'bg-ink-primary hover:bg-white text-canvas border border-white/20 shadow-sm',
  secondary: 'bg-surface-elevated hover:bg-surface-hover text-ink-primary border border-line-subtle',
  ghost: 'bg-transparent hover:bg-white/[0.06] text-ink-secondary hover:text-ink-primary border border-transparent',
  danger: 'bg-red-600/15 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40',
};

const SIZE_CLS: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-2 text-xs min-h-[36px]',
  md: 'px-5 py-2.5 text-sm min-h-[42px]',
};

export const PillButton: React.FC<PillButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  className = '',
  type = 'button',
  children,
  ...rest
}) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-all duration-200 ease-standard cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent ${VARIANT_CLS[variant]} ${SIZE_CLS[size]} ${className}`}
    {...rest}
  >
    {children}
  </button>
);
