/**
 * Simple Domain — Offcanvas Drawer & Tactical Rail de Sesiones (Angular Cyberpunk HUD)
 * Desktop (>=768px): rail/drawer lateral existente (sin cambios de flujo).
 * Móvil (<768px): offcanvas dedicado en portal (MobileOffcanvasDrawer) sin ocupar flujo.
 */

import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronUp, Cpu, CreditCard, Package, PanelLeftClose, Plug, Plus, Users } from 'lucide-react';
import { getStoredUser } from '../../services/controlPlaneService';
import { useIsMobile } from '../../hooks/useIsMobile';
import { UiModeToggle } from '../chat/UiModeToggle';
import { RelicLogo } from '../layout/RelicLogo';
import { SettingsPopover } from '../settings/SettingsPopover';
import { MobileOffcanvasDrawer } from './MobileOffcanvasDrawer';
import { SidebarCollapsedRail } from './SidebarCollapsedRail';
import { SidebarDrawer } from './SidebarDrawer';
import { SidebarSessions } from './SidebarSessions';
import { SidebarProps, formatRoleLabel, getInitials } from './sidebarUtils';

const navBtnCls = 'w-full flex items-center gap-2 px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs';
const adminBtnCls = 'w-full flex items-center justify-between px-2.5 py-2 bg-[#0b0d14] hover:bg-cyber-red/15 border border-cyber-red/40 hover:border-cyber-red text-gray-100 transition-colors cursor-pointer text-xs cut-corner-xs';

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen, onOpen, onClose, conversations = [], activeConversationId = null,
  onSelectConversation, onNewConversation, onOpenModels, installedModelsCount = 0,
  onOpenConnectors, onOpenSkills, onOpenPlans, onOpenVersions, onOpenAdmin, onOpenServers,
  onOpenAnalytics, onLogout, onDeleteConversation, onRenameConversation,
  currentUser, userName, userEmail, userRole, isAccountActive,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const isMobile = useIsMobile();

  const resolvedUser = currentUser ?? getStoredUser();
  const effectiveRole = userRole ?? resolvedUser?.role ?? 'user';
  const isAdmin = effectiveRole === 'admin';
  const isAnalyst = effectiveRole === 'analyst';
  const defaultName = isAdmin ? 'Administrador' : 'Operador Local';
  const rawName = userName ?? resolvedUser?.name;
  const effectiveName = rawName && rawName.trim() ? rawName : defaultName;
  const effectiveEmail = userEmail ?? resolvedUser?.email ?? '';
  const effectiveActive = isAdmin || Boolean(isAccountActive ?? resolvedUser?.activeAccount ?? true);
  const roleLabel = formatRoleLabel(effectiveRole);
  const initials = getInitials(effectiveName, effectiveRole);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSettingsOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isSettingsOpen, onClose]);

  // Close drawer on session change (deterministic).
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

  // Ensure body scroll lock is not left behind when switching to desktop.
  useEffect(() => {
    if (!isMobile && typeof document !== 'undefined') {
      // MobileOffcanvasDrawer cleans up on unmount; this is a defensive restore.
      const root = document.getElementById('root');
      if (root && root.getAttribute('aria-hidden') === 'true' && !isOpen) {
        root.removeAttribute('aria-hidden');
        (root as HTMLElement & { inert?: boolean }).inert = false;
      }
    }
  }, [isMobile, isOpen]);

  const wrapClose = (fn?: () => void) => (fn ? () => { fn(); onClose(); } : undefined);

  const routeKey = `${typeof window !== 'undefined' ? window.location.pathname : ''}::${activeConversationId ?? ''}`;

  // ===== MOBILE: offcanvas portal only (no in-flow sidebar) =====
  if (isMobile) {
    return (
      <MobileOffcanvasDrawer
        open={isOpen}
        onClose={onClose}
        routeKey={routeKey}
        ariaLabel="Menú principal"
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
              onClick={() => { onNewConversation?.(); onClose(); }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-cyber-red/15 hover:bg-cyber-red/25 border border-cyber-red text-white cut-corner-sm font-tech uppercase tracking-wider transition-all cursor-pointer text-xs font-bold"
              title="Iniciar nueva conversación"
            >
              <Plus className="h-3.5 w-3.5 text-cyber-red" />
              <span>[+ NUEVA SESIÓN]</span>
            </button>
          </div>

          {/* M6: cambio rápido de modelo + toggle Simple/Avanzado */}
          <div className="mb-2.5 shrink-0 space-y-2">
            {onOpenModels && (
              <button
                type="button"
                onClick={() => { onOpenModels(); onClose(); }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs"
                title="Cambiar modelo activo"
              >
                <span className="flex items-center gap-2"><Cpu className="h-3.5 w-3.5 text-cyber-red" /><span>Modelo activo / cambiar</span></span>
                <span className="px-1.5 py-0.5 bg-[#050508] border border-[#232736] text-cyber-red text-[10px] font-mono font-bold">{installedModelsCount}</span>
              </button>
            )}
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#0b0d14] border border-[#232736] cut-corner-xs">
              <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">Modo de vista</span>
              <UiModeToggle compact />
            </div>
          </div>

          {/* M6: navegación principal (sin telemetría densa/paneles multi-columna) */}
          <nav className="mb-2.5 flex flex-col gap-1.5 shrink-0" aria-label="Navegación principal">
            {onOpenConnectors && (
              <button type="button" onClick={() => { onOpenConnectors(); onClose(); }} className={navBtnCls} title="Conectores y herramientas MCP">
                <Plug className="h-3.5 w-3.5 text-cyber-red" /><span>Conectores</span>
              </button>
            )}
            {onOpenSkills && (
              <button type="button" onClick={() => { onOpenSkills(); onClose(); }} className={navBtnCls} title="Skills e instrucciones personalizadas">
                <BookOpen className="h-3.5 w-3.5 text-cyber-red" /><span>Skills</span>
              </button>
            )}
            {!isAdmin && !isAnalyst && onOpenPlans && (
              <button type="button" onClick={() => { onOpenPlans(); onClose(); }} className={navBtnCls} title="Planes Cloud & RELIC Local Desktop">
                <CreditCard className="h-3.5 w-3.5 text-cyber-red" /><span>Planes & Desktop</span>
              </button>
            )}
            {isAdmin && onOpenVersions && (
              <button type="button" onClick={() => { onOpenVersions(); onClose(); }} className={navBtnCls} title="Versiones de Plataforma">
                <Package className="h-3.5 w-3.5 text-cyber-red" /><span>Versiones</span>
              </button>
            )}
            {isAdmin && onOpenAdmin && (
              <button type="button" onClick={() => { onOpenAdmin(); onClose(); }} className={adminBtnCls} title="Gestión de Usuarios y Políticas">
                <span className="flex items-center gap-2"><Users className="h-3.5 w-3.5 text-cyber-red" /><span>Panel Admin</span></span>
                <span className="text-[9px] px-1.5 py-0.5 bg-cyber-red/20 border border-cyber-red/50 text-cyber-red font-tech uppercase">ADMIN</span>
              </button>
            )}
          </nav>

          {/* M6: selector de sesión/chat */}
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

        <div className="relative shrink-0 p-2 border-t border-[#232736] bg-[#050508]">
          <SettingsPopover
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            userName={effectiveName}
            userEmail={effectiveEmail}
            userRole={effectiveRole}
            isAccountActive={effectiveActive}
            isCollapsedRail={false}
            onOpenModels={() => { onOpenModels?.(); onClose(); }}
            onOpenAnalytics={undefined}
            onOpenAdmin={wrapClose(onOpenAdmin)}
            onOpenConnectors={wrapClose(onOpenConnectors)}
            onOpenSkills={wrapClose(onOpenSkills)}
            onOpenPlans={!isAdmin && !isAnalyst ? wrapClose(onOpenPlans) : undefined}
            onOpenVersions={isAdmin ? wrapClose(onOpenVersions) : undefined}
            onLogout={wrapClose(onLogout)}
          />
          <button
            type="button"
            onClick={() => setIsSettingsOpen((prev) => !prev)}
            aria-label="Abrir configuración de perfil"
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 cut-corner-xs border text-left transition-colors cursor-pointer ${
              isSettingsOpen ? 'bg-[#121622] border-cyber-red' : 'bg-[#0b0d14] hover:bg-[#121622] border-[#232736] hover:border-cyber-red/60'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 cut-corner-xs bg-cyber-red/15 border border-cyber-red text-cyber-red flex items-center justify-center text-xs font-tech font-bold shrink-0">[{initials}]</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-gray-100 truncate">{effectiveName}</span>
                  <span className={`text-[9px] px-1.5 py-0.5 font-tech uppercase tracking-wider border shrink-0 ${isAdmin ? 'bg-cyber-red/20 border-cyber-red/60 text-cyber-red' : 'bg-[#050508] border-[#232736] text-gray-300'}`}>{roleLabel}</span>
                </div>
                <div className="text-[10px] text-gray-400 truncate mt-0.5 font-mono">{effectiveEmail || (effectiveActive ? 'CUENTA ACTIVA' : 'INACTIVA')}</div>
              </div>
            </div>
            <ChevronUp className={`w-4 h-4 text-cyber-red shrink-0 transition-transform ${isSettingsOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </MobileOffcanvasDrawer>
    );
  }

  // ===== DESKTOP: comportamiento existente intacto =====
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/75 z-40 backdrop-blur-xs transition-opacity sm:hidden"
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
          <SidebarCollapsedRail
            isAdmin={isAdmin}
            isAnalyst={isAnalyst}
            onOpen={onOpen}
            onNewConversation={onNewConversation}
            onOpenModels={onOpenModels}
            onOpenConnectors={onOpenConnectors}
            onOpenSkills={onOpenSkills}
            onOpenPlans={onOpenPlans}
            onOpenVersions={onOpenVersions}
            onOpenAdmin={onOpenAdmin}
            onOpenServers={onOpenServers}
          />
        ) : (
          <SidebarDrawer
            isAdmin={isAdmin}
            isAnalyst={isAnalyst}
            onClose={onClose}
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSelectConversation={onSelectConversation}
            onNewConversation={onNewConversation}
            onOpenModels={onOpenModels}
            installedModelsCount={installedModelsCount}
            onOpenConnectors={onOpenConnectors}
            onOpenSkills={onOpenSkills}
            onOpenPlans={onOpenPlans}
            onOpenVersions={onOpenVersions}
            onOpenAdmin={onOpenAdmin}
            onOpenServers={onOpenServers}
            onOpenAnalytics={onOpenAnalytics}
            onDeleteConversation={onDeleteConversation}
            onRenameConversation={onRenameConversation}
          />
        )}

        <div className="relative shrink-0 p-2 border-t border-[#232736] bg-[#050508]">
          <SettingsPopover
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            userName={effectiveName}
            userEmail={effectiveEmail}
            userRole={effectiveRole}
            isAccountActive={effectiveActive}
            isCollapsedRail={!isOpen}
            onOpenModels={() => { onOpenModels?.(); onClose(); }}
            onOpenAnalytics={wrapClose(onOpenAnalytics)}
            onOpenAdmin={wrapClose(onOpenAdmin)}
            onOpenConnectors={wrapClose(onOpenConnectors)}
            onOpenSkills={wrapClose(onOpenSkills)}
            onOpenPlans={!isAdmin && !isAnalyst ? wrapClose(onOpenPlans) : undefined}
            onOpenVersions={isAdmin ? wrapClose(onOpenVersions) : undefined}
            onLogout={wrapClose(onLogout)}
          />

          {!isOpen ? (
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => setIsSettingsOpen((prev) => !prev)}
                aria-label="Perfil y configuración de operador"
                title={`${effectiveName} (${roleLabel})`}
                className={`w-9 h-9 cut-corner-xs border flex items-center justify-center text-[11px] font-tech font-bold tracking-wider cursor-pointer transition-colors ${
                  isSettingsOpen ? 'bg-cyber-red text-white border-cyber-red' : 'bg-[#0b0d14] hover:bg-[#141824] text-cyber-red border-cyber-red/60 hover:border-cyber-red'
                }`}
              >
                [{initials}]
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsSettingsOpen((prev) => !prev)}
              aria-label="Abrir configuración de perfil"
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 cut-corner-xs border text-left transition-colors cursor-pointer ${
                isSettingsOpen ? 'bg-[#121622] border-cyber-red' : 'bg-[#0b0d14] hover:bg-[#121622] border-[#232736] hover:border-cyber-red/60'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 cut-corner-xs bg-cyber-red/15 border border-cyber-red text-cyber-red flex items-center justify-center text-xs font-tech font-bold shrink-0">[{initials}]</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-gray-100 truncate">{effectiveName}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 font-tech uppercase tracking-wider border shrink-0 ${isAdmin ? 'bg-cyber-red/20 border-cyber-red/60 text-cyber-red' : 'bg-[#050508] border-[#232736] text-gray-300'}`}>{roleLabel}</span>
                  </div>
                  <div className="text-[10px] text-gray-400 truncate mt-0.5 font-mono">{effectiveEmail || (effectiveActive ? 'CUENTA ACTIVA' : 'INACTIVA')}</div>
                </div>
              </div>
              <ChevronUp className={`w-4 h-4 text-cyber-red shrink-0 transition-transform ${isSettingsOpen ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
