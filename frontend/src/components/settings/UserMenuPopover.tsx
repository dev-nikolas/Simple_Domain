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
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt2 ${
          danger ? 'text-gray-300 hover:bg-danger/15 hover:text-danger' : 'text-gray-200 hover:bg-white/[0.06] hover:translate-x-0.5'
        }`}
      >
        <Icon className={`w-4 h-4 transition-colors duration-200 ${danger ? 'text-gray-400' : 'text-accent-hover'}`} />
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
      className={`absolute z-50 w-64 bg-surface-alt2 border border-white/10 rounded-2xl shadow-cyber-panel font-sans overflow-hidden transition-all duration-200 ease-out origin-bottom-left ${
        isCollapsedRail ? 'left-[calc(100%+8px)] bottom-2' : 'left-[calc(100%+8px)] bottom-3'
      }`}
      style={{ animation: 'relicMenuIn 180ms cubic-bezier(0.2,0.8,0.2,1)' }}
    >
      <div className="px-4 py-3.5 border-b border-white/10 bg-surface">
        {(identity.roleLabel || identity.showAccountStatus) && (
          <p className="text-[10px] uppercase tracking-wider text-ink-muted mb-2">Cuenta</p>
        )}
        <p className="text-sm font-semibold text-white truncate">{identity.name}</p>
        {identity.email && <p className="text-[11px] text-ink-secondary truncate mt-0.5">{identity.email}</p>}
        {(identity.roleLabel || identity.showAccountStatus) && (
          <div className="flex items-center gap-2 mt-2.5">
            {identity.roleLabel && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${identity.isAdmin ? 'bg-accent-muted/30 text-accent-hover border-accent/30' : 'bg-white/[0.06] text-gray-300 border-white/10'}`}>
                <User className="w-3 h-3" />
                {identity.roleLabel}
              </span>
            )}
            {identity.showAccountStatus && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${identity.isAccountActive ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/30' : 'bg-danger-bg/50 text-danger-soft border-danger/30'}`}>
                {identity.isAccountActive ? 'ACTIVA' : 'SUSPENDIDA'}
              </span>
            )}
          </div>
        )}
      </div>

      {accountActions.length > 0 && (
        <div className="p-2 border-b border-white/10">
          {accountActions.map(renderAction)}
        </div>
      )}
      {toolActions.length > 0 && (
        <div className="p-2 border-b border-white/10">
          <p className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-ink-muted">Herramientas</p>
          {toolActions.map(renderAction)}
        </div>
      )}
      {sessionActions.length > 0 && <div className="p-2">{sessionActions.map(renderAction)}</div>}
    </div>
  );
};
