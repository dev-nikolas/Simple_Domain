import React from 'react';

export type CardSurface = 1 | 2;
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: CardSurface;
  padding?: CardPadding;
  bordered?: boolean;
  interactive?: boolean;
}

const SURFACE_CLASSES: Record<CardSurface, string> = {
  1: 'bg-relic-surface-1',
  2: 'bg-relic-surface-2',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-4 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export const Card: React.FC<CardProps> = ({
  surface = 1,
  padding = 'md',
  bordered = false,
  interactive = false,
  className = '',
  children,
  ...rest
}) => (
  <div
    className={`rounded-card ${SURFACE_CLASSES[surface]} ${
      bordered ? 'border border-relic-border' : ''
    } ${
      interactive
        ? 'transition-colors duration-base ease-standard hover:bg-relic-surface-hover'
        : ''
    } ${PADDING_CLASSES[padding]} ${className}`}
    {...rest}
  >
    {children}
  </div>
);
