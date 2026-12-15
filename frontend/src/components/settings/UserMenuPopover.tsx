import React, { useEffect, useRef } from 'react';
import { BarChart3, BookOpen, Cpu, LogOut, Plug, Shield, User, UserCircle2 } from 'lucide-react';
import { SidebarIdentity, UserMenuAction } from '../sidebar/sidebarUtils';

interface UserMenuPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  identity: SidebarIdentity;
  isCollapsedRail?: boolean;
  actions: UserMenuAction[];
}

const iconById: Record<UserMenuAction['id'], React.ComponentType<{ className?: string }>> = {
  models: Cpu,
  analytics: BarChart3,
  admin: Shield,
  connectors: Plug,
  skills: BookOpen,
  config: Shield,
  profile: UserCircle2,
  logout: LogOut,
};

export const UserMenuPopover: React.FC<UserMenuPopoverProps> = ({
  isOpen,
  onClose,
  identity,
  isCollapsedRail = false,
  actions,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const handleClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClick);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClick);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const visible = actions.filter((a) => a.visible !== false && a.onClick);
  const accountActions = visible.filter((a) => a.id === 'models' || a.id === 'analytics' || a.id === 'config' || a.id === 'profile');
  const toolActions = visible.filter((a) => a.id === 'admin' || a.id === 'connectors' || a.id === 'skills');
  const sessionActions = visible.filter((a) => a.id === 'logout');

  const renderAction = (action: UserMenuAction) => {
    const Icon = iconById[action.id] || User;
    const danger = action.tone === 'danger' || action.id === 'logout';
    return (
      <button
        key={action.id}
        type="button"
        onClick={() => { action.onClick?.(); onClose(); }}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-control text-sm font-medium transition-colors duration-base cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${
          danger ? 'text-relic-text hover:bg-relic-surface-hover' : 'text-relic-text hover:bg-relic-surface-hover '
        }`}
      >
        <Icon className={`w-4 h-4 transition-colors duration-200 ${danger ? 'text-relic-muted' : 'text-relic-muted'}`} />
        <span>{action.label}</span>
      </button>
    );
  };

  return (
    <div
      ref={popoverRef}
      id="user-menu-popover"
      role="dialog"
      aria-label="Menú de usuario"
      className={`absolute z-50 bg-relic-surface-1 border border-relic-border rounded-card shadow-cyber-panel font-sans overflow-hidden transition-colors duration-base ease-out ${
        isCollapsedRail
          ? 'left-[calc(100%+8px)] bottom-2 w-64 origin-bottom-left'
          : 'left-2 right-2 bottom-[72px] w-auto origin-bottom'
      }`}
      style={{ animation: 'relicMenuIn 180ms cubic-bezier(0.2,0.8,0.2,1)' }}
    >
      <div className="px-4 py-4 border-b border-relic-border bg-relic-surface-1">
        {(identity.roleLabel || identity.showAccountStatus) && (
          <p className="text-xs uppercase tracking-wider text-relic-muted mb-2">Cuenta</p>
        )}
        <p className="text-sm font-semibold text-relic-text truncate">{identity.name}</p>
        {identity.email && <p className="text-xs text-relic-muted truncate mt-0.5">{identity.email}</p>}
        {(identity.roleLabel || identity.showAccountStatus) && (
          <div className="flex items-center gap-2 mt-2.5">
            {identity.roleLabel && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-badge text-xs font-medium border ${identity.isAdmin ? 'bg-relic-surface-2 text-relic-muted border-relic-border' : 'bg-relic-surface-2 text-relic-text border-relic-border'}`}>
                <User className="w-3 h-3" />
                {identity.roleLabel}
              </span>
            )}
            {identity.showAccountStatus && !identity.isAccountActive && (
              <span className={`px-2 py-0.5 rounded-badge text-xs font-medium border ${identity.isAccountActive ? 'bg-relic-ok-subtle text-relic-ok border-transparent' : 'bg-relic-danger-subtle text-relic-danger border-relic-danger/40'}`}>
                Suspendida
              </span>
            )}
          </div>
        )}
      </div>

      {accountActions.length > 0 && (
        <div className="p-2 border-b border-relic-border">
          {accountActions.map(renderAction)}
        </div>
      )}
      {toolActions.length > 0 && (
        <div className="p-2 border-b border-relic-border">
          <p className="px-3 py-1.5 text-xs uppercase tracking-wider text-relic-muted">Herramientas</p>
          {toolActions.map(renderAction)}
        </div>
      )}
      {sessionActions.length > 0 && <div className="p-2">{sessionActions.map(renderAction)}</div>}
    </div>
  );
};
