import React, { useState } from 'react';
import {
  BarChart3, BookOpen, ChevronDown, Cpu, FileText, MoreHorizontal, PanelLeftClose,
  Plug, Search, Server, Settings, SquarePen, UserCircle2, Users,
} from 'lucide-react';
import { Conversation } from '../../types/conversations';
import { SidebarNavItem } from './sidebarUtils';
import { SidebarSessions } from './SidebarSessions';
import { useIsMobile } from '../../hooks/useIsMobile';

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
  activeNavId?: string | null;
}

const navBtnCls =
  'w-full flex items-center gap-2.5 px-3 py-2 rounded-control text-sm font-medium transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg';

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

const PRIMARY_NAV_IDS = ['models', 'connectors', 'skills'] as const;

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  onClose, navItems, conversations, activeConversationId, onSelectConversation, onNewConversation,
  onDeleteConversation, onRenameConversation, brandSubtitle = 'Asistente local',
  newConversationLabel = 'Nueva conversación', navAriaLabel = 'Navegación principal', closeLabel = 'Colapsar panel',
  activeNavId = null,
}) => {
  void brandSubtitle;
  const isMobile = useIsMobile();
  const closeAfterNav = () => { if (isMobile) onClose(); };
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);

  const visibleNav = navItems.filter((i) => i.visible !== false && i.onClick);
  const primaryNav = PRIMARY_NAV_IDS
    .map((id) => visibleNav.find((i) => i.id === id))
    .filter((i): i is SidebarNavItem => Boolean(i));
  const primaryIds = new Set<string>(PRIMARY_NAV_IDS);
  const moreNav = visibleNav.filter((i) => !primaryIds.has(i.id));

  const renderNavItem = (item: SidebarNavItem) => {
    const Icon = iconById[item.id] || Cpu;
    const isActive = item.id === activeNavId;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => { item.onClick?.(); closeAfterNav(); }}
        className={`${navBtnCls}${item.badge !== undefined ? ' justify-between' : ''} ${isActive ? 'bg-relic-surface-2 text-relic-text' : 'text-relic-muted hover:text-relic-text hover:bg-relic-surface-2'}`}
        title={item.label}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
      >
        <span className="flex items-center gap-2.5">
          <Icon className={`h-4 w-4 ${isActive ? 'text-relic-accent' : 'text-relic-muted'}`} />
          <span>{item.label}</span>
        </span>
        {item.badge !== undefined && (
          <span className="px-2 py-0.5 rounded-badge bg-relic-surface-2 text-relic-text text-xs font-medium">{item.badge}</span>
        )}
      </button>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 p-3 pb-0 font-sans">
      <div className="flex items-center justify-between pb-3 mb-2 shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden px-1">
          <img src="/relic_mark.svg" alt="RELIC" className="w-6 h-6 object-contain shrink-0" />
          <span className="text-sm font-semibold tracking-tight text-relic-text truncate">RELIC</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => { setSearchOpen((v) => !v); if (searchOpen) setSearchQuery(''); }}
            className={`w-9 h-9 rounded-control flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${searchOpen ? 'bg-relic-surface-2 text-relic-text' : 'bg-transparent hover:bg-relic-surface-2 text-relic-muted hover:text-relic-text'}`}
            title="Buscar conversaciones"
            aria-label="Buscar conversaciones"
            aria-pressed={searchOpen}
          >
            <Search className="h-4 w-4" />
          </button>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-control bg-transparent hover:bg-relic-surface-2 text-relic-muted hover:text-relic-text flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg" title={closeLabel} aria-label={closeLabel}>
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="mb-2 shrink-0">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar conversaciones..."
            aria-label="Buscar conversaciones"
            autoFocus
            className="w-full bg-relic-surface-2 border border-relic-border rounded-control px-3 py-2 text-sm text-relic-text placeholder:text-relic-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent"
          />
        </div>
      )}

      {onNewConversation && (
        <div className="mb-2 shrink-0">
          <button type="button" onClick={() => { onNewConversation(); closeAfterNav(); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-control text-sm font-medium text-relic-text hover:bg-relic-surface-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg" title={`Iniciar ${newConversationLabel.toLowerCase()}`} aria-label={newConversationLabel}>
            <SquarePen className="h-4 w-4 text-relic-muted" />
            <span>{newConversationLabel}</span>
          </button>
        </div>
      )}

      {visibleNav.length > 0 && (
        <div className="mb-2 shrink-0">
          <nav className="flex flex-col gap-0.5 max-h-56 overflow-y-auto" aria-label={navAriaLabel}>
            {primaryNav.map(renderNavItem)}
            {moreNav.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  className={navBtnCls}
                  aria-expanded={moreOpen}
                  aria-label="Más opciones"
                  title="Más"
                >
                  <span className="flex items-center gap-2.5">
                    <MoreHorizontal className="h-4 w-4 text-relic-muted" />
                    <span>Más</span>
                  </span>
                  <ChevronDown className={`h-4 w-4 text-relic-muted ml-auto transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
                </button>
                {moreOpen && <div className="flex flex-col gap-0.5 pl-1">{moreNav.map(renderNavItem)}</div>}
              </>
            )}
          </nav>
        </div>
      )}

      <div className="border-t border-relic-border shrink-0" />

      <div className="flex-1 min-h-0 flex flex-col">
        <SidebarSessions
          conversations={conversations}
          activeId={activeConversationId}
          searchQuery={searchQuery}
          onSelect={(c) => { onSelectConversation?.(c); closeAfterNav(); }}
          onDelete={onDeleteConversation}
          onRename={onRenameConversation}
        />
      </div>
    </div>
  );
};
