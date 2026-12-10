import React from 'react';
import { BarChart3, BookOpen, Cpu, PanelLeftClose, Plug, Plus, Server, Shield, UserCircle2, Users } from 'lucide-react';
import { Conversation } from '../../types/conversations';
import { SidebarNavItem } from './sidebarUtils';
import { SidebarSessions } from './SidebarSessions';

interface SidebarDrawerProps {
  onClose: () => void;
  navItems: SidebarNavItem[];
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation?: (c: Conversation) => void;
  onNewConversation?: () => void;
  onDeleteConversation?: (id: string, t: string) => void;
  onRenameConversation?: (id: string, newTitle: string) => void;
  brandSubtitle?: string;
  newConversationLabel?: string;
  navAriaLabel?: string;
  closeLabel?: string;
}

const navBtnCls =
  'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-gray-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt';

const iconById: Record<string, React.ComponentType<{ className?: string }>> = {
  models: Cpu, connectors: Plug, skills: BookOpen, admin: Users, servers: Server, analytics: BarChart3, config: Shield, profile: UserCircle2,
};

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  onClose, navItems, conversations, activeConversationId, onSelectConversation, onNewConversation,
  onDeleteConversation, onRenameConversation, brandSubtitle = 'Asistente local',
  newConversationLabel = 'Nueva conversación', navAriaLabel = 'Navegación principal', closeLabel = 'Colapsar panel',
}) => (
  <div className="flex-1 flex flex-col min-h-0 p-3 pb-0 font-sans">
    <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10 shrink-0">
      <div className="flex items-center gap-2.5 overflow-hidden px-1">
        <img src="/relic_mark.svg" alt="RELIC" className="w-6 h-6 object-contain shrink-0" />
        <div className="flex flex-col min-w-0">
          <span className="text-sm font-semibold tracking-tight text-white truncate">RELIC</span>
          <span className="text-[11px] text-gray-400 truncate">{brandSubtitle}</span>
        </div>
      </div>
      <button type="button" onClick={onClose} className="w-8 h-8 rounded-xl bg-transparent hover:bg-white/[0.07] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt" title={closeLabel} aria-label={closeLabel}>
        <PanelLeftClose className="h-4 w-4" />
      </button>
    </div>

    {onNewConversation && (
      <div className="mb-3 shrink-0">
        <button type="button" onClick={() => { onNewConversation(); onClose(); }} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-accent-muted hover:bg-accent text-white transition-colors cursor-pointer text-[13px] font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt" title={`Iniciar ${newConversationLabel.toLowerCase()}`} aria-label={newConversationLabel}>
          <Plus className="h-4 w-4" />
          <span>{newConversationLabel}</span>
        </button>
      </div>
    )}

    <nav className="mb-3 flex flex-col gap-0.5 shrink-0" aria-label={navAriaLabel}>
      {navItems.filter((i) => i.visible !== false && i.onClick).map((item) => {
        const Icon = iconById[item.id] || Cpu;
        return (
          <button key={item.id} type="button" onClick={() => { item.onClick?.(); onClose(); }} className={`${navBtnCls}${item.badge !== undefined ? ' justify-between' : ''}`} title={item.label} aria-label={item.label}>
            <span className="flex items-center gap-2.5">
              <Icon className="h-4 w-4 text-accent-hover" />
              <span>{item.label}</span>
            </span>
            {item.badge !== undefined && (
              <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-gray-300 text-[11px] font-medium">{item.badge}</span>
            )}
          </button>
        );
      })}
    </nav>

    <div className="flex-1 min-h-0 flex flex-col">
      <SidebarSessions
        conversations={conversations}
        activeId={activeConversationId}
        onSelect={(c) => { onSelectConversation?.(c); onClose(); }}
        onDelete={onDeleteConversation}
        onRename={onRenameConversation}
      />
    </div>
  </div>
);
