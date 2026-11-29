/**
 * Simple Domain — Offcanvas Drawer & Tactical Rail de Sesiones (Angular Cyberpunk HUD)
 * Principio de Responsabilidad Única (SRP): Único toggle de offcanvas, navegación HUD, historial de sesiones y trigger único de perfil.
 */

import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Brain,
  ChevronUp,
  Cpu,
  CreditCard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { Conversation } from '../types/conversations';
import { ControlPlaneUser, getStoredUser } from '../services/controlPlaneService';
import { SidebarSessions } from './SidebarSessions';
import { RelicLogo } from './RelicLogo';
import { SettingsPopover } from './SettingsPopover';

interface SidebarProps {
  isOpen: boolean;
  onOpen?: () => void;
  onClose: () => void;
  conversations?: Conversation[];
  activeConversationId?: string | null;
  onSelectConversation?: (c: Conversation) => void;
  onNewConversation?: () => void;
  onOpenModels?: () => void;
  installedModelsCount?: number;
  onOpenAbilities?: () => void;
  onOpenMemory?: () => void;
  onOpenPlans?: () => void;
  onOpenAdmin?: () => void;
  onOpenAnalytics?: () => void;
  onLogout?: () => void;
  onDeleteConversation?: (id: string, t: string) => void;
  onRenameConversation?: (id: string, newTitle: string) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  currentUser?: ControlPlaneUser | null;
  userName?: string;
  userEmail?: string;
  userRole?: 'admin' | 'analyst' | 'user' | string;
  isAccountActive?: boolean;
}

function formatRoleLabel(role?: string): string {
  switch (role) {
    case 'admin':
      return 'ADMINISTRADOR';
    case 'analyst':
      return 'ANALISTA';
    case 'user':
    default:
      return 'OPERADOR';
  }
}

function getInitials(name: string, role?: string): string {
  if (role === 'admin') return 'AD';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onOpen,
  onClose,
  conversations = [],
  activeConversationId = null,
  onSelectConversation,
  onNewConversation,
  onOpenModels,
  installedModelsCount = 0,
  onOpenAbilities,
  onOpenMemory,
  onOpenPlans,
  onOpenAdmin,
  onOpenAnalytics,
  onLogout,
  onDeleteConversation,
  onRenameConversation,
  searchQuery = '',
  onSearchChange,
  currentUser,
  userName,
  userEmail,
  userRole,
  isAccountActive,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const resolvedUser = currentUser ?? getStoredUser();
  const effectiveName = userName ?? resolvedUser?.name ?? 'Operador Local';
  const effectiveEmail = userEmail ?? resolvedUser?.email ?? '';
  const effectiveRole = userRole ?? resolvedUser?.role ?? 'user';
  const isAdmin = effectiveRole === 'admin';
  const effectiveActive =
    isAdmin || Boolean(isAccountActive ?? resolvedUser?.activeAccount ?? true);
  const roleLabel = formatRoleLabel(effectiveRole);
  const initials = getInitials(effectiveName, effectiveRole);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSettingsOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isSettingsOpen, onClose]);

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
          /* Collapsed Angular HUD Rail (w-14) — Single Offcanvas Toggle at Top */
          <div className="flex-1 flex flex-col items-center py-2.5 gap-1.5">
            <button
              type="button"
              onClick={() => onOpen?.()}
              className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-[#232736] hover:border-cyber-red flex items-center justify-center transition-colors cursor-pointer cut-corner-xs group"
              title="Desplegar panel táctico RELIC"
              aria-label="Abrir panel lateral"
            >
              <PanelLeftOpen className="w-4 h-4 text-cyber-red group-hover:scale-105 transition-transform" />
            </button>

            <div className="w-6 border-t border-[#232736] my-0.5" />

            <button
              type="button"
              onClick={() => onNewConversation?.()}
              className="w-9 h-9 bg-[#0b0d14] hover:bg-cyber-red/15 border border-cyber-red/60 hover:border-cyber-red text-gray-100 flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
              title="Nueva operación / conversación"
              aria-label="Nueva conversación"
            >
              <Plus className="h-4 w-4 text-cyber-red" />
            </button>

            {onOpenModels && (
              <button
                type="button"
                onClick={() => onOpenModels()}
                className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-transparent hover:border-[#232736] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
                title="Modelos (.relic)"
                aria-label="Modelos"
              >
                <Cpu className="h-4 w-4" />
              </button>
            )}

            {onOpenAbilities && (
              <button
                type="button"
                onClick={() => onOpenAbilities()}
                className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-transparent hover:border-[#232736] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
                title="Habilidades / MCP"
                aria-label="Habilidades / MCP"
              >
                <Sparkles className="h-4 w-4" />
              </button>
            )}

            {onOpenMemory && (
              <button
                type="button"
                onClick={() => onOpenMemory()}
                className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-transparent hover:border-[#232736] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
                title="Memoria Episódica"
                aria-label="Memoria Episódica"
              >
                <Brain className="h-4 w-4" />
              </button>
            )}

            {onOpenPlans && (
              <button
                type="button"
                onClick={() => onOpenPlans()}
                className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-transparent hover:border-[#232736] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
                title="Planes & Desktop"
                aria-label="Planes y Suscripción"
              >
                <CreditCard className="h-4 w-4" />
              </button>
            )}

            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => onOpenAdmin()}
                className="w-9 h-9 bg-[#0b0d14] hover:bg-cyber-red/15 border border-cyber-red/30 hover:border-cyber-red text-cyber-red flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
                title="Admin: Usuarios y Políticas"
                aria-label="Usuarios y Políticas"
              >
                <Users className="h-4 w-4" />
              </button>
            )}
          </div>
        ) : (
          /* Expanded Angular HUD Drawer */
          <div className="flex-1 flex flex-col min-h-0 p-2.5 pb-0">
            {/* Header: RELIC Brand + Single Collapse Toggle */}
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[#232736] shrink-0">
              <div className="flex items-center gap-2 overflow-hidden px-1">
                <div className="w-7 h-7 bg-[#0b0d14] border border-cyber-red/60 flex items-center justify-center cut-corner-xs shrink-0">
                  <RelicLogo size={16} color="#ff1f3d" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-tech text-xs tracking-widest text-white font-black truncate">
                    RELIC // HUD
                  </span>
                  <span className="text-[9px] text-cyber-red font-mono tracking-wider uppercase">
                    SYS.CONVERSATIONAL
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 bg-[#0b0d14] hover:bg-[#141824] border border-[#232736] hover:border-cyber-red text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
                title="Colapsar panel lateral"
                aria-label="Colapsar panel"
              >
                <PanelLeftClose className="h-4 w-4 text-cyber-red" />
              </button>
            </div>

            {/* Primary Angular HUD Button: Nueva Conversación */}
            <div className="mb-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onNewConversation?.();
                  onClose();
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-cyber-red/15 hover:bg-cyber-red/25 border border-cyber-red text-white cut-corner-sm font-tech uppercase tracking-wider transition-all cursor-pointer text-xs font-bold"
                title="Iniciar nueva conversación"
              >
                <Plus className="h-3.5 w-3.5 text-cyber-red" />
                <span>[+ NUEVA SESIÓN]</span>
              </button>
            </div>

            {/* Compact Angular HUD Navigation Items (gap-1.5) */}
            <nav className="mb-2.5 flex flex-col gap-1.5 shrink-0" aria-label="Navegación principal">
              {onOpenModels && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenModels();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs"
                  title="Gestionar, descargar y convertir modelos .relic"
                >
                  <span className="flex items-center gap-2">
                    <Cpu className="h-3.5 w-3.5 text-cyber-red" />
                    <span>Modelos (.relic)</span>
                  </span>
                  <span className="px-1.5 py-0.5 bg-[#050508] border border-[#232736] text-cyber-red text-[10px] font-mono font-bold">
                    {installedModelsCount}
                  </span>
                </button>
              )}

              {onOpenAbilities && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenAbilities();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs"
                  title="Habilidades, conectores MCP y reglas aprendidas"
                >
                  <Sparkles className="h-3.5 w-3.5 text-cyber-red" />
                  <span>Habilidades / MCP</span>
                </button>
              )}

              {onOpenMemory && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenMemory();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs"
                  title="Memoria Episódica"
                >
                  <Brain className="h-3.5 w-3.5 text-cyber-red" />
                  <span>Memoria Episódica</span>
                </button>
              )}

              {onOpenPlans && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenPlans();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs"
                  title="Planes Cloud & RELIC Local Desktop"
                >
                  <CreditCard className="h-3.5 w-3.5 text-cyber-red" />
                  <span>Planes & Desktop</span>
                </button>
              )}

              {isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenAdmin();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#0b0d14] hover:bg-cyber-red/15 border border-cyber-red/40 hover:border-cyber-red text-gray-100 transition-colors cursor-pointer text-xs cut-corner-xs"
                  title="Gestión de Usuarios y Políticas"
                >
                  <span className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-cyber-red" />
                    <span>Usuarios & Políticas</span>
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 bg-cyber-red/20 border border-cyber-red/50 text-cyber-red font-tech uppercase">
                    ADMIN
                  </span>
                </button>
              )}

              {isAdmin && onOpenAnalytics && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenAnalytics();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#0b0d14] hover:bg-cyber-red/15 border border-cyber-red/40 hover:border-cyber-red text-gray-100 transition-colors cursor-pointer text-xs cut-corner-xs"
                  title="Telemetría y Analítica de Inferencia"
                >
                  <span className="flex items-center gap-2">
                    <BarChart3 className="h-3.5 w-3.5 text-cyber-red" />
                    <span>Telemetría / Analítica</span>
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 bg-cyber-red/20 border border-cyber-red/50 text-cyber-red font-tech uppercase">
                    HUD
                  </span>
                </button>
              )}
            </nav>

            {/* Sessions List */}
            <div className="flex-1 min-h-0 flex flex-col">
              <SidebarSessions
                conversations={conversations}
                activeId={activeConversationId}
                onSelect={(c) => {
                  onSelectConversation?.(c);
                  onClose();
                }}
                onDelete={onDeleteConversation}
                onRename={onRenameConversation}
                searchQuery={searchQuery}
                onSearchChange={onSearchChange}
              />
            </div>
          </div>
        )}

        {/* Bottom Pinned User Profile Footer — ONE Unified Trigger */}
        <div className="relative shrink-0 p-2 border-t border-[#232736] bg-[#050508]">
          <SettingsPopover
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            userName={effectiveName}
            userEmail={effectiveEmail}
            userRole={effectiveRole}
            isAccountActive={effectiveActive}
            isCollapsedRail={!isOpen}
            onOpenModels={() => {
              onOpenModels?.();
              onClose();
            }}
            onOpenAnalytics={
              onOpenAnalytics
                ? () => {
                    onOpenAnalytics();
                    onClose();
                  }
                : undefined
            }
            onOpenAdmin={
              onOpenAdmin
                ? () => {
                    onOpenAdmin();
                    onClose();
                  }
                : undefined
            }
            onOpenAbilities={
              onOpenAbilities
                ? () => {
                    onOpenAbilities();
                    onClose();
                  }
                : undefined
            }
            onOpenMemory={
              onOpenMemory
                ? () => {
                    onOpenMemory();
                    onClose();
                  }
                : undefined
            }
            onOpenPlans={
              onOpenPlans
                ? () => {
                    onOpenPlans();
                    onClose();
                  }
                : undefined
            }
            onLogout={
              onLogout
                ? () => {
                    onLogout();
                    onClose();
                  }
                : undefined
            }
          />

          {!isOpen ? (
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => setIsSettingsOpen((prev) => !prev)}
                aria-label="Perfil y configuración de operador"
                title={`${effectiveName} (${roleLabel})`}
                className={`w-9 h-9 cut-corner-xs border flex items-center justify-center text-[11px] font-tech font-bold tracking-wider cursor-pointer transition-colors ${
                  isSettingsOpen
                    ? 'bg-cyber-red text-white border-cyber-red'
                    : 'bg-[#0b0d14] hover:bg-[#141824] text-cyber-red border-cyber-red/60 hover:border-cyber-red'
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
                isSettingsOpen
                  ? 'bg-[#121622] border-cyber-red'
                  : 'bg-[#0b0d14] hover:bg-[#121622] border-[#232736] hover:border-cyber-red/60'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 cut-corner-xs bg-cyber-red/15 border border-cyber-red text-cyber-red flex items-center justify-center text-xs font-tech font-bold shrink-0">
                  [{initials}]
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-gray-100 truncate">
                      {effectiveName}
                    </span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 font-tech uppercase tracking-wider border shrink-0 ${
                        isAdmin
                          ? 'bg-cyber-red/20 border-cyber-red/60 text-cyber-red'
                          : 'bg-[#050508] border-[#232736] text-gray-300'
                      }`}
                    >
                      {roleLabel}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-400 truncate mt-0.5 font-mono">
                    {effectiveEmail || (effectiveActive ? 'CUENTA ACTIVA' : 'INACTIVA')}
                  </div>
                </div>
              </div>
              <ChevronUp
                className={`w-4 h-4 text-cyber-red shrink-0 transition-transform ${
                  isSettingsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
