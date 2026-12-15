import React from 'react';
import { BarChart3, BookOpen, Cpu, FileText, PanelLeftOpen, Plug, Plus, Server, Settings, Shield, UserCircle2, Users } from 'lucide-react';
import { SidebarIdentity, SidebarNavItem, getInitials } from './sidebarUtils';

interface SidebarCollapsedRailProps {
  onOpen?: () => void;
  onNewConversation?: () => void;
  navItems: SidebarNavItem[];
  newConversationLabel?: string;
  identity?: SidebarIdentity;
  isUserMenuOpen?: boolean;
  onToggleUserMenu?: () => void;
  activeNavId?: string | null;
}

const iconById: Record<string, React.ComponentType<{ className?: string }>> = {
  models: Cpu,
  connectors: Plug,
  skills: BookOpen,
  admin: Users,
  users: Users,
  audit: FileText,
  servers: Server,
  analytics: BarChart3,
  config: Settings,
  profile: UserCircle2,
};

export const SidebarCollapsedRail: React.FC<SidebarCollapsedRailProps> = ({
  onOpen,
  onNewConversation,
  navItems,
  newConversationLabel = 'Nueva conversación',
  identity,
  isUserMenuOpen = false,
  onToggleUserMenu,
  activeNavId = null,
}) => {
  const initials = identity
    ? (identity.initials || getInitials(identity.name, identity.isAdmin ? 'admin' : 'user'))
    : 'US';

  return (
    <aside className="flex w-14 shrink-0 flex-col overflow-hidden border-r border-relic-border bg-relic-surface-1 h-full" aria-label="Barra lateral colapsada">
      <div className="pt-3 flex items-center justify-center shrink-0">
        <button type="button" onClick={onOpen} className="w-9 h-9 rounded-control bg-transparent hover:bg-relic-surface-hover text-relic-muted hover:text-relic-text flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg" title="Expandir menú" aria-label="Expandir menú">
          <PanelLeftOpen className="h-[18px] w-[18px]" />
        </button>
      </div>

      <div className="pt-3 flex items-center justify-center shrink-0">
        <button type="button" onClick={onNewConversation} className="w-9 h-9 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover text-relic-text border border-relic-border flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg" title={newConversationLabel} aria-label={newConversationLabel}>
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <nav className="mt-4 flex-1 flex flex-col items-center gap-1 overflow-y-auto" aria-label="Navegación principal">
        {navItems.filter((i) => i.visible !== false && i.onClick).map((item) => {
          const Icon = iconById[item.id] || Shield;
          const isActive = item.id === activeNavId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`relative w-9 h-9 rounded-control flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${isActive ? 'bg-relic-surface-2 text-relic-accent ring-1 ring-relic-border-strong' : 'bg-transparent hover:bg-relic-surface-hover text-relic-muted hover:text-relic-text'}`}
              title={item.label}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon className="h-4 w-4" />
              {item.badge !== undefined && item.badge !== 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-control bg-relic-surface-2 text-xs leading-4 text-relic-text text-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {identity && onToggleUserMenu && (
        <div className="py-3 border-t border-relic-border flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={onToggleUserMenu}
            title="Cuenta y ajustes"
            aria-label="Abrir menú de usuario"
            aria-expanded={isUserMenuOpen}
            aria-haspopup="dialog"
            aria-controls="user-menu-popover"
            className={`w-9 h-9 rounded-control flex items-center justify-center text-xs font-semibold transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${
              identity.isAdmin
                ? 'bg-relic-surface-2 text-relic-muted border-relic-border hover:bg-relic-surface-hover'
                : 'bg-relic-surface-2 text-relic-text border-relic-border hover:bg-relic-surface-hover'
            } ${isUserMenuOpen ? 'ring-2 ring-relic-accent' : ''}`}
          >
            {initials}
          </button>
        </div>
      )}
    </aside>
  );
};
