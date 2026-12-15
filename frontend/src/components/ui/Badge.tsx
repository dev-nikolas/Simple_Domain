import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';

export type BadgeTone = 'neutral' | 'ok' | 'warn' | 'danger';

export interface BadgeProps {
  tone?: BadgeTone;
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-relic-surface-2 text-relic-muted border-relic-border',
  ok: 'bg-relic-ok-subtle text-relic-ok border-transparent',
  warn: 'bg-relic-warn-subtle text-relic-warn border-transparent',
  danger: 'bg-relic-danger-subtle text-relic-danger border-transparent',
};

function getDefaultIcon(tone: BadgeTone): React.ReactNode {
  if (tone === 'ok') return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  if (tone === 'warn') return <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  if (tone === 'danger') return <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  return null;
}

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  icon,
  className = '',
  children,
}) => {
  const resolvedIcon = icon !== undefined ? icon : getDefaultIcon(tone);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-badge text-xs font-medium leading-none border whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {resolvedIcon}
      <span>{children}</span>
    </span>
  );
};
