/**
 * Simple Domain — Offcanvas & Rail RELIC HUD para Usuario Final
 * Mismo lenguaje visual angular RELIC HUD, con Telemetría / Analítica y sin Panel Admin ni Versiones.
 * Móvil (<768px): offcanvas dedicado en portal (MobileOffcanvasDrawer) sin ocupar flujo.
 * Desktop (>=768px): rail/drawer lateral persistente (sin regresión).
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
  Plug,
  Plus,
  Settings,
  Trash2,
  User,
} from 'lucide-react';
import { Conversation } from '../../types/conversations';
import { RelicLogo } from '../../components/layout/RelicLogo';
import { UserSettingsPopover } from './UserSettingsPopover';
import { useIsMobile } from '../../hooks/useIsMobile';
import { MobileOffcanvasDrawer } from '../../components/sidebar/MobileOffcanvasDrawer';
import { UiModeToggle } from '../../components/chat/UiModeToggle';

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
  'w-full flex items-center gap-2 px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs';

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

  // Close drawer on session change (deterministic, mobile).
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

  // Defensive restore if switching to desktop while open.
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

  const routeKey = `${typeof window !== 'undefined' ? window.location.pathname : ''}::${activeConversationId ?? ''}`;

  const sessionsList = (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="pt-2 border-t border-[#1e2232] flex items-center justify-between text-[10px] uppercase tracking-wider shrink-0 mb-1.5">
        <span className="text-cyber-red font-bold flex items-center gap-1.5">
          <MessageSquare className="w-3 h-3" />
          SESIONES // CHAT
        </span>
        <span className="text-gray-500">{conversations.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 min-h-0">
        {conversations.map((conv) => {
          const isActive = conv.id === activeConversationId;
          const timeStr = new Date(conv.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          return (
            <div
              key={conv.id}
              className={`group p-2.5 border transition-colors ${
                isActive
                  ? 'bg-[#16080c] border-cyber-red text-white'
                  : 'bg-[#0b0d14] border-[#232736] hover:border-[#343a54] text-gray-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv);
                    onClose();
                  }}
                  className="flex-1 min-w-0 text-left text-xs font-semibold truncate cursor-pointer"
                >
                  {conv.title}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteConversation(conv.id, conv.title)}
                  title="Eliminar sesión"
                  className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-500 hover:text-cyber-red cursor-pointer transition-opacity"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-gray-500">
                <span className="flex items-center gap-1">
                  <Clock className="w-2.5 h-2.5" />
                  {timeStr}
                </span>
                <span>{conv.message_count ?? 0} msg</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const userFooter = (collapsed: boolean) => (
    <div className="relative shrink-0 p-2 border-t border-[#232736] bg-[#050508]">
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

      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        className={`w-full border border-[#232736] hover:border-cyber-red bg-[#0b0d14] transition-colors cursor-pointer flex items-center ${
          !collapsed ? 'justify-between px-2.5 py-2' : 'justify-center p-2'
        }`}
        title="Usuario"
        aria-label="Abrir menú de usuario"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 border border-cyber-red/60 bg-[#16080c] text-[10px] font-bold text-cyber-red shrink-0">
            [US]
          </span>
          {!collapsed && <span className="text-xs font-bold text-gray-200 truncate">Usuario</span>}
        </div>
        {!collapsed && (
          <ChevronUp className={`w-3.5 h-3.5 text-gray-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
        )}
      </button>
    </div>
  );

  // ===== MOBILE: offcanvas portal only (no in-flow sidebar) =====
  if (isMobile) {
    return (
      <MobileOffcanvasDrawer
        open={isOpen}
        onClose={onClose}
        routeKey={routeKey}
        ariaLabel="Menú de usuario"
      >
        <div className="flex-1 flex flex-col min-h-0 p-2.5 pb-0">
          <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[#232736] shrink-0">
            <div className="flex items-center gap-2 overflow-hidden px-1">
              <div className="w-7 h-7 bg-[#0b0d14] border border-cyber-red/60 flex items-center justify-center cut-corner-xs shrink-0">
                <RelicLogo size={16} color="#ff1f3d" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-tech text-xs tracking-widest text-white font-black truncate">RELIC // HUD</span>
                <span className="text-[9px] text-cyber-red font-mono tracking-wider uppercase">SYS.CONVERSATIONAL</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 bg-[#0b0d14] hover:bg-[#141824] border border-[#232736] hover:border-cyber-red text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
              title="Cerrar menú"
              aria-label="Cerrar menú"
            >
              <PanelLeftClose className="h-4 w-4 text-cyber-red" />
            </button>
          </div>

          <div className="mb-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onNewConversation();
                onClose();
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-cyber-red/15 hover:bg-cyber-red/25 border border-cyber-red text-white cut-corner-sm font-tech uppercase tracking-wider transition-all cursor-pointer text-xs font-bold"
              title="Iniciar nueva conversación"
            >
              <Plus className="h-3.5 w-3.5 text-cyber-red" />
              <span>[+ NUEVA SESIÓN]</span>
            </button>
          </div>

          {/* Cambio rápido de modelo + toggle Simple/Avanzado */}
          <div className="mb-2.5 shrink-0 space-y-2">
            <button
              type="button"
              onClick={() => {
                onOpenModels();
                onClose();
              }}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs"
              title="Cambiar modelo activo"
            >
              <span className="flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5 text-cyber-red" />
                <span>Modelo activo / cambiar</span>
              </span>
              <span className="px-1.5 py-0.5 bg-[#050508] border border-[#232736] text-cyber-red text-[10px] font-mono font-bold">
                {installedModelsCount}
              </span>
            </button>
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#0b0d14] border border-[#232736] cut-corner-xs">
              <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">Modo de vista</span>
              <UiModeToggle compact />
            </div>
          </div>

          {/* Navegación principal */}
          <nav className="mb-2.5 flex flex-col gap-1.5 shrink-0" aria-label="Navegación principal">
            <button type="button" onClick={() => { onOpenConnectors(); onClose(); }} className={navBtnCls} title="Conectores y herramientas MCP">
              <Plug className="h-3.5 w-3.5 text-cyber-red" />
              <span>Conectores</span>
            </button>
            <button type="button" onClick={() => { onOpenSkills(); onClose(); }} className={navBtnCls} title="Skills e instrucciones personalizadas">
              <BookOpen className="h-3.5 w-3.5 text-cyber-red" />
              <span>Skills</span>
            </button>
            <button type="button" onClick={() => { onOpenAnalytics(); onClose(); }} className={navBtnCls} title="Telemetría / Analítica">
              <Activity className="h-3.5 w-3.5 text-cyber-red" />
              <span>Telemetría / Analítica</span>
            </button>
            <button type="button" onClick={() => { onOpenConfig(); onClose(); }} className={navBtnCls} title="Configuración">
              <Settings className="h-3.5 w-3.5 text-cyber-red" />
              <span>Configuración</span>
            </button>
            <button type="button" onClick={() => { onOpenProfile(); onClose(); }} className={navBtnCls} title="Mi Perfil y Privacidad">
              <User className="h-3.5 w-3.5 text-cyber-red" />
              <span>Mi Perfil</span>
            </button>
          </nav>

          {sessionsList}
        </div>

        {userFooter(false)}
      </MobileOffcanvasDrawer>
    );
  }

  // ===== DESKTOP: comportamiento existente intacto =====
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/75 z-40 backdrop-blur-xs sm:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed sm:relative top-0 bottom-0 left-0 z-50 sm:z-40 shrink-0 bg-[#050508] border-r border-[#232736] shadow-2xl shadow-black/80 transition-all duration-150 font-mono flex flex-col justify-between select-none ${
          isOpen ? 'w-[84vw] max-w-xs sm:w-72' : 'w-14'
        }`}
      >
        {!isOpen ? (
          <div className="flex flex-col items-center py-2.5 gap-2">
            <button
              type="button"
              onClick={onOpen}
              title="Expandir menú"
              className="w-9 h-9 border border-[#232736] hover:border-cyber-red bg-[#0b0d14] text-gray-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNewConversation}
              title="Nueva sesión"
              className="w-9 h-9 border border-cyber-red/70 bg-[#16080c] hover:bg-cyber-red text-cyber-red hover:text-white flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenModels}
              title="Modelos de IA"
              className="w-9 h-9 border border-[#232736] hover:border-cyber-red bg-[#0b0d14] text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <Cpu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenConnectors}
              title="Conectores"
              className="w-9 h-9 border border-[#232736] hover:border-cyber-red bg-[#0b0d14] text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <Plug className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenSkills}
              title="Skills"
              className="w-9 h-9 border border-[#232736] hover:border-cyber-red bg-[#0b0d14] text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenAnalytics}
              title="Telemetría / Analítica"
              className="w-9 h-9 border border-[#232736] hover:border-cyber-red bg-[#0b0d14] text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <Activity className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenConfig}
              title="Configuración"
              className="w-9 h-9 border border-[#232736] hover:border-cyber-red bg-[#0b0d14] text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenProfile}
              title="Mi Perfil y Privacidad"
              className="w-9 h-9 border border-[#232736] hover:border-cyber-red bg-[#0b0d14] text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <User className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-0 p-2.5 gap-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-[#232736]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 border border-cyber-red/70 bg-[#0b0d14] flex items-center justify-center cut-corner-xs shrink-0">
                  <RelicLogo size={16} color="#ff1f3d" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white tracking-wider">RELIC // HUD</div>
                  <div className="text-[9px] text-cyber-red uppercase tracking-widest">SYS.CONVERSATIONAL</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                title="Contraer"
                className="p-1.5 border border-[#232736] hover:border-cyber-red bg-[#0b0d14] text-gray-400 hover:text-white cursor-pointer"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={wrapClose(onNewConversation)}
              className="w-full py-2 px-3 border border-cyber-red bg-[#16080c] hover:bg-cyber-red/20 text-white text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-cyber-red" />
              <span>[+ NUEVA SESIÓN]</span>
            </button>

            <nav className="space-y-1.5 text-xs">
              <button
                type="button"
                onClick={wrapClose(onOpenModels)}
                className="w-full px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121521] border border-[#232736] hover:border-cyber-red text-left text-gray-200 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Cpu className="w-3.5 h-3.5 text-cyber-red" />
                  Modelos de IA
                </span>
                <span className="px-1.5 py-0.5 text-[10px] border border-cyber-red/40 bg-[#16080c] text-cyber-red font-bold">
                  {installedModelsCount}
                </span>
              </button>
              <button
                type="button"
                onClick={wrapClose(onOpenConnectors)}
                className="w-full px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121521] border border-[#232736] hover:border-cyber-red text-left text-gray-200 flex items-center gap-2 cursor-pointer"
              >
                <Plug className="w-3.5 h-3.5 text-cyber-red" />
                <span>Conectores</span>
              </button>
              <button
                type="button"
                onClick={wrapClose(onOpenSkills)}
                className="w-full px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121521] border border-[#232736] hover:border-cyber-red text-left text-gray-200 flex items-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-cyber-red" />
                <span>Skills</span>
              </button>
              <button
                type="button"
                onClick={wrapClose(onOpenAnalytics)}
                className="w-full px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121521] border border-[#232736] hover:border-cyber-red text-left text-gray-200 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-cyber-red" />
                  Telemetría / Analítica
                </span>
                <span className="px-1.5 py-0.5 text-[9px] border border-cyber-red/40 bg-[#16080c] text-cyber-red font-bold">
                  HUD
                </span>
              </button>
              <button
                type="button"
                onClick={wrapClose(onOpenConfig)}
                className="w-full px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121521] border border-[#232736] hover:border-cyber-red text-left text-gray-200 flex items-center gap-2 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-cyber-red" />
                <span>Configuración</span>
              </button>
              <button
                type="button"
                onClick={wrapClose(onOpenProfile)}
                className="w-full px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121521] border border-[#232736] hover:border-cyber-red text-left text-gray-200 flex items-center gap-2 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-cyber-red" />
                <span>Mi Perfil</span>
              </button>
            </nav>

            <div className="pt-2 border-t border-[#1e2232] flex items-center justify-between text-[10px] uppercase tracking-wider">
              <span className="text-cyber-red font-bold flex items-center gap-1.5">
                <MessageSquare className="w-3 h-3" />
                SESIONES // CHAT
              </span>
              <span className="text-gray-500">{conversations.length}</span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {conversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const timeStr = new Date(conv.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                return (
                  <div
                    key={conv.id}
                    className={`group p-2.5 border transition-colors ${
                      isActive
                        ? 'bg-[#16080c] border-cyber-red text-white'
                        : 'bg-[#0b0d14] border-[#232736] hover:border-[#343a54] text-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left text-xs font-semibold truncate cursor-pointer"
                      >
                        {conv.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteConversation(conv.id, conv.title)}
                        title="Eliminar sesión"
                        className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-500 hover:text-cyber-red cursor-pointer transition-opacity"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-gray-500">
                      <span className="flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        {timeStr}
                      </span>
                      <span>{conv.message_count ?? 0} msg</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {userFooter(!isOpen)}
      </aside>
    </>
  );
};

export default UserSidebar;
