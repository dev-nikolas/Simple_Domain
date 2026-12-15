import React from 'react';

interface SurfaceCardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  interactive?: boolean;
  padding?: 'sm' | 'md' | 'lg';
}

const PADDING_MAP = {
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  elevated = false,
  interactive = false,
  padding = 'md',
  className = '',
  children,
  ...rest
}) => (
  <div
    className={`rounded-3xl border border-line-subtle ${
      elevated ? 'bg-surface-elevated' : 'bg-surface'
    } ${
      interactive ? 'hover:bg-surface-elevated hover:border-white/15 transition-all duration-200 ease-standard' : ''
    } ${PADDING_MAP[padding]} ${className}`}
    {...rest}
  >
    {children}
  </div>
);
