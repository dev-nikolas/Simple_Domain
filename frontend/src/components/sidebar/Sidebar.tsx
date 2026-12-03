/**
 * Simple Domain — Offcanvas Drawer & Tactical Rail de Sesiones (Angular Cyberpunk HUD)
 * Principio de Responsabilidad Única (SRP): Único toggle de offcanvas, navegación HUD, historial de sesiones y trigger único de perfil.
 */

import React, { useEffect, useState } from 'react';
import { ChevronUp } from 'lucide-react';
import { getStoredUser } from '../../services/controlPlaneService';
import { SettingsPopover } from '../settings/SettingsPopover';
import { SidebarCollapsedRail } from './SidebarCollapsedRail';
import { SidebarDrawer } from './SidebarDrawer';
import { SidebarProps, formatRoleLabel, getInitials } from './sidebarUtils';

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen, onOpen, onClose, conversations = [], activeConversationId = null,
  onSelectConversation, onNewConversation, onOpenModels, installedModelsCount = 0,
  onOpenAbilities, onOpenMemory, onOpenPlans, onOpenVersions, onOpenAdmin, onOpenServers,
  onOpenAnalytics, onLogout, onDeleteConversation, onRenameConversation,
  searchQuery = '', onSearchChange, currentUser, userName, userEmail, userRole, isAccountActive,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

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

  const wrapClose = (fn?: () => void) => (fn ? () => { fn(); onClose(); } : undefined);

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
            onOpenAbilities={onOpenAbilities}
            onOpenMemory={onOpenMemory}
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
            onOpenAbilities={onOpenAbilities}
            onOpenMemory={onOpenMemory}
            onOpenPlans={onOpenPlans}
            onOpenVersions={onOpenVersions}
            onOpenAdmin={onOpenAdmin}
            onOpenServers={onOpenServers}
            onOpenAnalytics={onOpenAnalytics}
            onDeleteConversation={onDeleteConversation}
            onRenameConversation={onRenameConversation}
            searchQuery={searchQuery}
            onSearchChange={onSearchChange}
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
            onOpenAbilities={wrapClose(onOpenAbilities)}
            onOpenMemory={wrapClose(onOpenMemory)}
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
