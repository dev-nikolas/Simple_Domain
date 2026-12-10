/**
 * Simple Domain — Offcanvas & Navigation Rail para Usuario Final (Material 3 Dark)
 * Móvil (<768px): offcanvas dedicado en portal (MobileOffcanvasDrawer) sin ocupar flujo.
 * Desktop (>=768px): rail/drawer lateral persistente.
 */

import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  ChevronUp,
  Clock,
  Cpu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Trash2,
  User,
} from 'lucide-react';
import { Conversation } from '../../types/conversations';
import { UserSettingsPopover } from './UserSettingsPopover';
import { useIsMobile } from '../../hooks/useIsMobile';
import { MobileOffcanvasDrawer } from '../../components/sidebar/MobileOffcanvasDrawer';

interface UserSidebarProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (conv: Conversation) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string, title: string) => void;
  onOpenModels: () => void;
  installedModelsCount: number;
  onOpenConnectors: () => void;
  onOpenSkills: () => void;
  onOpenAnalytics: () => void;
  onOpenConfig: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  userName?: string;
  userEmail?: string;
}

const navBtnCls =
  'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-gray-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer text-left';

const railBtnCls =
  'w-10 h-10 rounded-xl bg-transparent hover:bg-white/[0.07] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer';

export const UserSidebar: React.FC<UserSidebarProps> = ({
  isOpen,
  onOpen,
  onClose,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onOpenModels,
  installedModelsCount,
  onOpenConnectors,
  onOpenSkills,
  onOpenAnalytics,
  onOpenConfig,
  onOpenProfile,
  onLogout,
  userName,
  userEmail,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !menuOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, menuOpen, onClose]);

  const prevSessionRef = React.useRef(activeConversationId);
  useEffect(() => {
    if (!isMobile) {
      prevSessionRef.current = activeConversationId;
      return;
    }
    if (prevSessionRef.current !== activeConversationId) {
      prevSessionRef.current = activeConversationId;
      if (isOpen) onClose();
    }
  }, [activeConversationId, isMobile, isOpen, onClose]);

  useEffect(() => {
    if (!isMobile && typeof document !== 'undefined') {
      const root = document.getElementById('root');
      if (root && root.getAttribute('aria-hidden') === 'true' && !isOpen) {
        root.removeAttribute('aria-hidden');
        (root as HTMLElement & { inert?: boolean }).inert = false;
      }
    }
  }, [isMobile, isOpen]);

  const wrapClose = (fn: () => void) => () => {
    fn();
    onClose();
  };

  const displayName = userName && userName.trim() ? userName : 'Usuario';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'US';

  const routeKey = `${typeof window !== 'undefined' ? window.location.pathname : ''}::${activeConversationId ?? ''}`;

  const expandedContent = (
    <div className="flex-1 flex flex-col min-h-0 p-3 pb-0 font-sans">
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden px-1">
          <img
            src="/relic_mark.svg"
            alt="RELIC"
            className="w-6 h-6 object-contain shrink-0"
          />
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-semibold tracking-tight text-white truncate">RELIC</span>
            <span className="text-[11px] text-gray-400 truncate">Asistente local</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-xl bg-transparent hover:bg-white/[0.07] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          title="Contraer menú"
          aria-label="Contraer menú"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-3 shrink-0">
        <button
          type="button"
          onClick={wrapClose(onNewConversation)}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-accent-muted hover:bg-accent text-white transition-colors cursor-pointer text-[13px] font-medium shadow-sm"
          title="Iniciar nueva conversación"
        >
          <Plus className="h-4 w-4" />
          <span>Nueva conversación</span>
        </button>
      </div>

      <nav className="mb-3 flex flex-col gap-0.5 shrink-0" aria-label="Navegación principal">
        <button
          type="button"
          onClick={wrapClose(onOpenModels)}
          className={`${navBtnCls} justify-between`}
          title="Cambiar modelo activo"
        >
          <span className="flex items-center gap-2.5">
            <Cpu className="h-4 w-4 text-accent-hover" />
            <span>Modelos de IA</span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-gray-300 text-[11px] font-medium">
            {installedModelsCount}
          </span>
        </button>
        <button type="button" onClick={wrapClose(onOpenSkills)} className={navBtnCls} title="Skills e instrucciones personalizadas">
          <BookOpen className="h-4 w-4 text-accent-hover" />
          <span>Skills</span>
        </button>
        <button type="button" onClick={wrapClose(onOpenAnalytics)} className={navBtnCls} title="Analítica y consumo">
          <Activity className="h-4 w-4 text-accent-hover" />
          <span>Analítica</span>
        </button>
        <button type="button" onClick={wrapClose(onOpenConfig)} className={navBtnCls} title="Configuración">
          <Settings className="h-4 w-4 text-accent-hover" />
          <span>Configuración</span>
        </button>
        <button type="button" onClick={wrapClose(onOpenProfile)} className={navBtnCls} title="Mi Perfil y Privacidad">
          <User className="h-4 w-4 text-accent-hover" />
          <span>Mi Perfil</span>
        </button>
      </nav>

      <div className="flex-1 min-h-0 flex flex-col pt-3 border-t border-white/10">
        <div className="flex items-center justify-between px-2.5 pb-2 text-[11px] font-medium text-gray-400 shrink-0">
          <span className="flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-gray-500" />
            <span>Recientes</span>
          </span>
          <span className="text-[11px] text-gray-500">{conversations.length}</span>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1 pr-0.5 min-h-0">
          {conversations.length === 0 ? (
            <div className="px-3 py-6 text-xs text-gray-500 text-center">
              Sin conversaciones recientes
            </div>
          ) : (
            conversations.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const timeStr = new Date(conv.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              return (
                <div
                  key={conv.id}
                  className={`group px-3 py-2 rounded-xl border transition-colors ${
                    isActive
                      ? 'bg-accent-muted/15 border-accent/40 text-white'
                      : 'bg-transparent border-transparent hover:bg-white/[0.05] text-gray-300 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv);
                        onClose();
                      }}
                      className="flex-1 min-w-0 text-left text-[13px] font-medium truncate cursor-pointer"
                    >
                      {conv.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id, conv.title)}
                      title="Eliminar conversación"
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-gray-500 hover:text-accent-hover hover:bg-white/10 cursor-pointer transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-gray-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {timeStr}
                    </span>
                    <span>{conv.message_count ?? 0} msg</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  const userFooter = (collapsed: boolean) => (
    <div className="relative shrink-0 p-2.5 border-t border-white/10 bg-surface-alt">
      <UserSettingsPopover
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        userName={userName}
        userEmail={userEmail}
        isCollapsedRail={collapsed}
        onOpenModels={wrapClose(onOpenModels)}
        onOpenConnectors={wrapClose(onOpenConnectors)}
        onOpenSkills={wrapClose(onOpenSkills)}
        onOpenAnalytics={wrapClose(onOpenAnalytics)}
        onLogout={wrapClose(onLogout)}
      />

      {collapsed ? (
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-semibold cursor-pointer transition-colors ${
              menuOpen
                ? 'bg-accent-muted text-white border-accent'
                : 'bg-surface-alt2 hover:bg-surface-hover text-danger-soft border-white/10 hover:border-white/20'
            }`}
            title={displayName}
            aria-label="Abrir menú de usuario"
          >
            {initials}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className={`w-full rounded-2xl bg-surface-alt2 border transition-colors cursor-pointer flex items-center justify-between gap-2.5 px-3 py-2.5 text-left ${
            menuOpen
              ? 'border-accent/60 bg-surface-elevated'
              : 'border-white/10 hover:border-white/20 hover:bg-surface-elevated'
          }`}
          title={displayName}
          aria-label="Abrir menú de usuario"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="w-8 h-8 rounded-full bg-accent-muted/20 border border-accent/40 text-xs font-semibold text-danger-soft flex items-center justify-center shrink-0">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium text-white truncate">{displayName}</div>
              {userEmail && <div className="text-[11px] text-gray-400 truncate">{userEmail}</div>}
            </div>
          </div>
          <ChevronUp
            className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${menuOpen ? 'rotate-180 text-white' : ''}`}
          />
        </button>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <MobileOffcanvasDrawer
        open={isOpen}
        onClose={onClose}
        routeKey={routeKey}
        ariaLabel="Menú de usuario"
      >
        {expandedContent}
        {userFooter(false)}
      </MobileOffcanvasDrawer>
    );
  }

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-40 backdrop-blur-xs sm:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed sm:relative top-0 bottom-0 left-0 z-50 sm:z-40 shrink-0 bg-surface-alt border-r border-white/10 transition-all duration-200 font-sans flex flex-col justify-between select-none ${
          isOpen ? 'w-[84vw] max-w-xs sm:w-72' : 'w-16'
        }`}
      >
        {!isOpen ? (
          <div className="flex flex-col items-center py-3 gap-1.5">
            <button
              type="button"
              onClick={onOpen}
              title="Expandir menú"
              aria-label="Expandir menú"
              className="w-10 h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-gray-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <div className="w-6 border-t border-white/10 my-1" />
            <button
              type="button"
              onClick={onNewConversation}
              title="Nueva conversación"
              aria-label="Nueva conversación"
              className="w-10 h-10 rounded-full bg-accent-muted hover:bg-accent text-white flex items-center justify-center cursor-pointer transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button type="button" onClick={onOpenModels} title="Modelos de IA" className={railBtnCls}>
              <Cpu className="w-4 h-4" />
            </button>
            <button type="button" onClick={onOpenSkills} title="Skills" className={railBtnCls}>
              <BookOpen className="w-4 h-4" />
            </button>
            <button type="button" onClick={onOpenAnalytics} title="Analítica" className={railBtnCls}>
              <Activity className="w-4 h-4" />
            </button>
            <button type="button" onClick={onOpenConfig} title="Configuración" className={railBtnCls}>
              <Settings className="w-4 h-4" />
            </button>
            <button type="button" onClick={onOpenProfile} title="Mi Perfil y Privacidad" className={railBtnCls}>
              <User className="w-4 h-4" />
            </button>
          </div>
        ) : (
          expandedContent
        )}

        {userFooter(!isOpen)}
      </aside>
    </>
  );
};

export default UserSidebar;
