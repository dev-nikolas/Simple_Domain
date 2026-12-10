import React from 'react';
import { BarChart3, BookOpen, Cpu, PanelLeftOpen, Plug, Plus, Server, Shield, UserCircle2, Users } from 'lucide-react';
import { SidebarNavItem } from './sidebarUtils';

interface SidebarCollapsedRailProps {
  onOpen?: () => void;
  onNewConversation?: () => void;
  navItems: SidebarNavItem[];
  newConversationLabel?: string;
}

const iconById: Record<string, React.ComponentType<{ className?: string }>> = {
  models: Cpu, connectors: Plug, skills: BookOpen, admin: Users, servers: Server, analytics: BarChart3, config: Shield, profile: UserCircle2,
};

export const SidebarCollapsedRail: React.FC<SidebarCollapsedRailProps> = ({
  onOpen, onNewConversation, navItems, newConversationLabel = 'Nueva conversación',
}) => (
  <aside className="flex w-14 shrink-0 flex-col overflow-hidden border-r border-white/10 bg-surface-alt h-full" aria-label="Barra lateral colapsada">
    <div className="pt-3 flex items-center justify-center shrink-0">
      <button type="button" onClick={onOpen} className="w-9 h-9 rounded-xl bg-transparent hover:bg-white/[0.07] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt" title="Expandir menú" aria-label="Expandir menú">
        <PanelLeftOpen className="h-[18px] w-[18px]" />
      </button>
    </div>

    <div className="pt-3 flex items-center justify-center shrink-0">
      <button type="button" onClick={onNewConversation} className="w-9 h-9 rounded-xl bg-accent-muted/80 hover:bg-accent text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt" title={newConversationLabel} aria-label={newConversationLabel}>
        <Plus className="h-4 w-4" />
      </button>
    </div>

    <nav className="mt-4 flex flex-col items-center gap-1 shrink-0" aria-label="Navegación principal">
      {navItems.filter((i) => i.visible !== false && i.onClick).map((item) => {
        const Icon = iconById[item.id] || Cpu;
        return (
          <button key={item.id} type="button" onClick={item.onClick} className="relative w-9 h-9 rounded-xl bg-transparent hover:bg-white/[0.07] text-gray-400 hover:text-accent-hover flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt" title={item.label} aria-label={item.label}>
            <Icon className="h-4 w-4" />
            {item.badge !== undefined && item.badge !== 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-accent-muted text-[9px] leading-4 text-white text-center">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  </aside>
);
