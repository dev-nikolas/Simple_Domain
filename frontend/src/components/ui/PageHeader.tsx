import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  onBack?: () => void;
  backLabel?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  icon,
  badge,
  actions,
}) => (
  <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line-subtle pb-5 animate-m3-enter">
    <div className="flex items-center gap-3.5 min-w-0">
      {icon && (
        <div className="w-10 h-10 rounded-xl bg-relic-surface-2 border border-relic-border flex items-center justify-center shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-display font-semibold text-lg sm:text-xl text-ink-primary tracking-tight truncate">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="text-xs sm:text-[13px] text-ink-secondary truncate">{subtitle}</p>
        )}
      </div>
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
    )}
  </header>
);
