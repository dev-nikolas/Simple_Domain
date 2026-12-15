import React, { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { MobileOffcanvasDrawer } from './MobileOffcanvasDrawer';
import { SidebarCollapsedRail } from './SidebarCollapsedRail';
import { SidebarDrawer } from './SidebarDrawer';
import { SidebarIdentity, SidebarNavItem, UserMenuAction, getInitials } from './sidebarUtils';
import { UserMenuPopover } from '../settings/UserMenuPopover';
import { Conversation } from '../../types/conversations';

export interface AppSidebarProps {
  isOpen: boolean;
  onOpen?: () => void;
  onClose: () => void;
  conversations?: Conversation[];
  activeConversationId?: string | null;
  onSelectConversation?: (c: Conversation) => void;
  onNewConversation?: () => void;
  onDeleteConversation?: (id: string, title: string) => void;
  onRenameConversation?: (id: string, newTitle: string) => void;
  navItems: SidebarNavItem[];
  identity: SidebarIdentity;
  menuActions: UserMenuAction[];
  newConversationLabel?: string;
  navAriaLabel?: string;
  brandSubtitle?: string;
  drawerAriaLabel?: string;
  activeNavId?: string | null;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isOpen, onOpen, onClose, conversations = [], activeConversationId = null,
  onSelectConversation, onNewConversation, onDeleteConversation, onRenameConversation,
  navItems, identity, menuActions, newConversationLabel = 'Nueva conversación',
  navAriaLabel = 'Navegación principal', brandSubtitle = 'Asistente local',
  drawerAriaLabel = 'Menú principal', activeNavId = null,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isMenuOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isMenuOpen, onClose]);

  useEffect(() => {
    if (isMobile && isOpen) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId]);

  useEffect(() => {
    if (!isMobile && typeof document !== 'undefined') {
      const root = document.getElementById('root');
      if (root) { root.removeAttribute('aria-hidden'); root.removeAttribute('inert'); }
    }
  }, [isMobile, isOpen]);

  const initials = identity.initials || getInitials(identity.name, identity.isAdmin ? 'admin' : 'user');

  const footerButton = (
    <div className="p-2.5 border-t border-relic-border bg-relic-surface-1 shrink-0">
      <button
        type="button"
        onClick={() => setIsMenuOpen((v) => !v)}
        className={`w-full flex items-center gap-3 px-2 py-2 rounded-control transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${
          isMenuOpen ? 'bg-relic-surface-2 text-relic-text' : 'hover:bg-relic-surface-2 text-relic-text'
        }`}
        title="Cuenta y ajustes"
        aria-label="Abrir menú de usuario"
        aria-expanded={isMenuOpen}
        aria-haspopup="dialog"
        aria-controls="user-menu-popover"
      >
        <div className={`w-8 h-8 rounded-control flex items-center justify-center text-xs font-semibold shrink-0 border ${identity.isAdmin ? 'bg-relic-surface-2 text-relic-muted border-relic-border' : 'bg-relic-surface-2 text-relic-text border-relic-border'}`}>
          {initials}
        </div>
        <div className="flex-1 min-w-0 text-left">
          <p className="text-sm font-medium truncate">{identity.name}</p>
          <p className="text-xs text-relic-muted truncate">{identity.email || identity.roleLabel || ''}</p>
        </div>
        <Settings className="h-4 w-4 text-relic-muted shrink-0" aria-hidden="true" />
      </button>
    </div>
  );

  const drawerContent = (
    <>
      <SidebarDrawer
        onClose={onClose}
        navItems={navItems}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={onSelectConversation}
        onNewConversation={onNewConversation}
        onDeleteConversation={onDeleteConversation}
        onRenameConversation={onRenameConversation}
        brandSubtitle={brandSubtitle}
        newConversationLabel={newConversationLabel}
        navAriaLabel={navAriaLabel}
        activeNavId={activeNavId}
      />
      {footerButton}
    </>
  );

  const menu = (
    <UserMenuPopover
      isOpen={isMenuOpen}
      onClose={() => setIsMenuOpen(false)}
      identity={identity}
      isCollapsedRail={!isOpen && !isMobile}
      actions={menuActions}
    />
  );

  if (isMobile) {
    return (
      <>
        <MobileOffcanvasDrawer open={isOpen} onClose={onClose} routeKey={activeConversationId ?? '__home__'} ariaLabel={drawerAriaLabel}>
          <div className="h-full bg-relic-surface-1 flex flex-col relative">
            {drawerContent}
            {menu}
          </div>
        </MobileOffcanvasDrawer>
      </>
    );
  }

  return (
    <>
      {!isOpen && (
        <div className="relative hidden md:flex shrink-0 z-30 h-full">
          <SidebarCollapsedRail
            onOpen={onOpen}
            onNewConversation={onNewConversation}
            navItems={navItems}
            newConversationLabel={newConversationLabel}
            identity={identity}
            isUserMenuOpen={isMenuOpen}
            onToggleUserMenu={() => setIsMenuOpen((v) => !v)}
            activeNavId={activeNavId}
          />
          {menu}
        </div>
      )}
      {isOpen && (
        <aside className="hidden md:flex relative flex-col shrink-0 w-72 border-r border-relic-border bg-relic-surface-1 h-full overflow-visible z-30">
          {drawerContent}
          {menu}
        </aside>
      )}
    </>
  );
};
