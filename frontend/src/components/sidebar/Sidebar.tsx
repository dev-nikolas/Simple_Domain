/**
 * Simple Domain — Offcanvas Drawer & Navigation Rail (Material 3 Dark)
 * Desktop (>=768px): rail/drawer lateral persistente.
 * Móvil (<768px): offcanvas dedicado en portal (MobileOffcanvasDrawer) sin ocupar flujo.
 */

import React, { useEffect, useState } from 'react';
import { ChevronUp } from 'lucide-react';
import { getStoredUser } from '../../services/controlPlaneService';
import { useIsMobile } from '../../hooks/useIsMobile';
import { SettingsPopover } from '../settings/SettingsPopover';
import { MobileOffcanvasDrawer } from './MobileOffcanvasDrawer';
import { SidebarCollapsedRail } from './SidebarCollapsedRail';
import { SidebarDrawer } from './SidebarDrawer';
import { SidebarProps, formatRoleLabel, getInitials } from './sidebarUtils';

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
  const defaultName = isAdmin ? 'Administrador' : 'Usuario';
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

  const wrapClose = (fn?: () => void) => (fn ? () => { fn(); onClose(); } : undefined);
  const routeKey = `${typeof window !== 'undefined' ? window.location.pathname : ''}::${activeConversationId ?? ''}`;

  const renderUserFooter = (collapsed: boolean, mobileMode: boolean) => (
    <div className="relative shrink-0 p-2.5 border-t border-white/10 bg-[#111318]">
      <SettingsPopover
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        userName={effectiveName}
        userEmail={effectiveEmail}
        userRole={effectiveRole}
        isAccountActive={effectiveActive}
        isCollapsedRail={collapsed}
        onOpenModels={() => { onOpenModels?.(); onClose(); }}
        onOpenAnalytics={mobileMode ? undefined : wrapClose(onOpenAnalytics)}
        onOpenAdmin={wrapClose(onOpenAdmin)}
        onOpenConnectors={isAdmin ? wrapClose(onOpenConnectors) : undefined}
        onOpenSkills={wrapClose(onOpenSkills)}
        onOpenPlans={!isAdmin && !isAnalyst ? wrapClose(onOpenPlans) : undefined}
        onOpenVersions={isAdmin ? wrapClose(onOpenVersions) : undefined}
        onLogout={wrapClose(onLogout)}
      />

      {collapsed ? (
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={() => setIsSettingsOpen((prev) => !prev)}
            aria-label="Perfil y configuración de usuario"
            title={`${effectiveName} (${roleLabel})`}
            className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-semibold cursor-pointer transition-colors ${
              isSettingsOpen
                ? 'bg-[#9e2a3b] text-white border-[#b83244]'
                : 'bg-[#16181f] hover:bg-[#1c1f29] text-[#f29aa6] border-white/10 hover:border-white/20'
            }`}
          >
            {initials}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsSettingsOpen((prev) => !prev)}
          aria-label="Abrir configuración de perfil"
          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl bg-[#16181f] border text-left transition-colors cursor-pointer ${
            isSettingsOpen
              ? 'border-[#b83244]/60 bg-[#1a1d26]'
              : 'border-white/10 hover:border-white/20 hover:bg-[#1a1d26]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-full bg-[#9e2a3b]/20 border border-[#b83244]/40 text-[#f29aa6] flex items-center justify-center text-xs font-semibold shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-medium text-white truncate">{effectiveName}</span>
                {isAdmin && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#9e2a3b]/20 text-[#f29aa6] font-medium shrink-0">
                    {roleLabel}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-gray-400 truncate">
                {effectiveEmail || (effectiveActive ? 'Cuenta activa' : 'Inactiva')}
              </div>
            </div>
          </div>
          <ChevronUp
            className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${
              isSettingsOpen ? 'rotate-180 text-white' : ''
            }`}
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
        ariaLabel="Menú principal"
      >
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
          onOpenConnectors={isAdmin ? onOpenConnectors : undefined}
          onOpenSkills={onOpenSkills}
          onOpenPlans={onOpenPlans}
          onOpenVersions={onOpenVersions}
          onOpenAdmin={onOpenAdmin}
          onOpenServers={undefined}
          onOpenAnalytics={undefined}
          onDeleteConversation={onDeleteConversation}
          onRenameConversation={onRenameConversation}
        />
        {renderUserFooter(false, true)}
      </MobileOffcanvasDrawer>
    );
  }

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-40 backdrop-blur-xs transition-opacity sm:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed sm:relative top-0 bottom-0 left-0 z-50 sm:z-40 shrink-0 bg-[#111318] border-r border-white/10 transition-all duration-200 font-sans flex flex-col justify-between select-none ${
          isOpen ? 'w-[84vw] max-w-xs sm:w-72' : 'w-16'
        }`}
      >
        {!isOpen ? (
          <SidebarCollapsedRail
            isAdmin={isAdmin}
            isAnalyst={isAnalyst}
            onOpen={onOpen}
            onNewConversation={onNewConversation}
            onOpenModels={onOpenModels}
            onOpenConnectors={isAdmin ? onOpenConnectors : undefined}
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
            onOpenConnectors={isAdmin ? onOpenConnectors : undefined}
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

        {renderUserFooter(!isOpen, false)}
      </aside>
    </>
  );
};

export default Sidebar;
