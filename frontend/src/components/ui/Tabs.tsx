import React from 'react';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
}: TabsProps<T>): React.ReactElement {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-2 border-b border-relic-border overflow-x-auto ${className}`}
    >
      {items.map((item) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            className={`relative inline-flex items-center gap-2 min-h-[40px] px-3 py-2 text-sm font-medium whitespace-nowrap rounded-t-control transition-colors duration-base ease-standard cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset disabled:opacity-45 disabled:cursor-not-allowed ${
              isActive
                ? 'text-relic-text'
                : 'text-relic-muted hover:text-relic-text hover:bg-relic-surface-2'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span className="font-mono text-xs text-relic-muted">{item.count}</span>
            )}
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 bg-relic-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
