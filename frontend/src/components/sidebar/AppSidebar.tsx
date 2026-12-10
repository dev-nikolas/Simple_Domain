import React, { useEffect, useState } from 'react';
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
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isOpen, onOpen, onClose, conversations = [], activeConversationId = null,
  onSelectConversation, onNewConversation, onDeleteConversation, onRenameConversation,
  navItems, identity, menuActions, newConversationLabel = 'Nueva conversación',
  navAriaLabel = 'Navegación principal', brandSubtitle = 'Asistente local',
  drawerAriaLabel = 'Menú principal',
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
    <div className="p-3 border-t border-white/10 bg-surface-alt shrink-0">
      <button
        type="button"
        onClick={() => setIsMenuOpen((v) => !v)}
        className={`w-full flex items-center gap-3 px-2 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt ${
          isMenuOpen ? 'bg-surface-elevated text-white' : 'hover:bg-white/[0.05] text-gray-300 hover:text-white'
        }`}
        title="Cuenta y ajustes"
        aria-label="Abrir menú de usuario"
        aria-expanded={isMenuOpen}
        aria-haspopup="dialog"
        aria-controls="user-menu-popover"
      >
        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 border ${identity.isAdmin ? 'bg-accent-muted/30 text-accent-hover border-accent/30' : 'bg-surface-elevated text-gray-200 border-white/10'}`}>
          {initials}
        </div>
        <div className="flex-1 min-w-0 text-left">
          <p className="text-[13px] font-medium truncate">{identity.name}</p>
          <p className="text-[11px] text-gray-400 truncate">{identity.email || ''}</p>
        </div>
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
          <div className="h-full bg-surface-alt flex flex-col relative">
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
          />
          {menu}
        </div>
      )}
      {isOpen && (
        <aside className="hidden md:flex relative flex-col shrink-0 w-72 border-r border-white/10 bg-surface-alt h-full overflow-visible z-30">
          {drawerContent}
          {menu}
        </aside>
      )}
    </>
  );
};
