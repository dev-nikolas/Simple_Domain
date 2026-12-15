import React from 'react';

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

interface StatusBadgeProps {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}

const TONE_CLS: Record<BadgeTone, string> = {
  neutral: 'bg-surface-elevated text-ink-secondary border-line-subtle',
  success: 'bg-emerald-950/50 text-emerald-300 border-emerald-500/35',
  warning: 'bg-warning-bg text-warning border-warning/35',
  danger: 'bg-danger-bg text-danger-soft border-danger/35',
  info: 'bg-sky-950/50 text-info border-info/35',
  accent: 'bg-relic-surface-2 text-relic-muted border-relic-border',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  className = '',
  children,
}) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${TONE_CLS[tone]} ${className}`}
  >
    {children}
  </span>
);
