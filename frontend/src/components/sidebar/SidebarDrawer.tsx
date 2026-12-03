/**
 * Simple Domain — Expanded Angular HUD Drawer
 */

import React from 'react';
import { BarChart3, Brain, Cpu, CreditCard, Package, PanelLeftClose, Plus, Server, Sparkles, Users } from 'lucide-react';
import { Conversation } from '../../types/conversations';
import { SidebarSessions } from './SidebarSessions';
import { RelicLogo } from '../layout/RelicLogo';

interface SidebarDrawerProps {
  isAdmin: boolean;
  isAnalyst: boolean;
  onClose: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation?: (c: Conversation) => void;
  onNewConversation?: () => void;
  onOpenModels?: () => void;
  installedModelsCount: number;
  onOpenAbilities?: () => void;
  onOpenMemory?: () => void;
  onOpenPlans?: () => void;
  onOpenVersions?: () => void;
  onOpenAdmin?: () => void;
  onOpenServers?: () => void;
  onOpenAnalytics?: () => void;
  onDeleteConversation?: (id: string, t: string) => void;
  onRenameConversation?: (id: string, newTitle: string) => void;
  searchQuery: string;
  onSearchChange?: (query: string) => void;
}

const navBtnCls = 'w-full flex items-center gap-2 px-2.5 py-1.5 bg-[#0b0d14] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 hover:text-white transition-colors cursor-pointer text-xs cut-corner-xs';
const adminBtnCls = 'w-full flex items-center justify-between px-2.5 py-1.5 bg-[#0b0d14] hover:bg-cyber-red/15 border border-cyber-red/40 hover:border-cyber-red text-gray-100 transition-colors cursor-pointer text-xs cut-corner-xs';

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  isAdmin, isAnalyst, onClose, conversations, activeConversationId, onSelectConversation,
  onNewConversation, onOpenModels, installedModelsCount, onOpenAbilities, onOpenMemory,
  onOpenPlans, onOpenVersions, onOpenAdmin, onOpenServers, onOpenAnalytics, onDeleteConversation,
  onRenameConversation, searchQuery, onSearchChange,
}) => (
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
        title="Colapsar panel lateral"
        aria-label="Colapsar panel"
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

    <nav className="mb-2.5 flex flex-col gap-1.5 shrink-0" aria-label="Navegación principal">
      {onOpenModels && (
        <button type="button" onClick={() => { onOpenModels(); onClose(); }} className={`${navBtnCls} justify-between`} title="Gestionar, descargar y convertir modelos .relic">
          <span className="flex items-center gap-2"><Cpu className="h-3.5 w-3.5 text-cyber-red" /><span>Modelos de IA</span></span>
          <span className="px-1.5 py-0.5 bg-[#050508] border border-[#232736] text-cyber-red text-[10px] font-mono font-bold">{installedModelsCount}</span>
        </button>
      )}
      {onOpenAbilities && (
        <button type="button" onClick={() => { onOpenAbilities(); onClose(); }} className={navBtnCls} title="Habilidades, conectores MCP y reglas aprendidas">
          <Sparkles className="h-3.5 w-3.5 text-cyber-red" /><span>Habilidades / MCP</span>
        </button>
      )}
      {onOpenMemory && (
        <button type="button" onClick={() => { onOpenMemory(); onClose(); }} className={navBtnCls} title="Memoria Episódica">
          <Brain className="h-3.5 w-3.5 text-cyber-red" /><span>Memoria Episódica</span>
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
      {isAdmin && onOpenServers && (
        <button type="button" onClick={() => { onOpenServers(); onClose(); }} className={adminBtnCls} title="Monitoreo de Servidores y Salud">
          <span className="flex items-center gap-2"><Server className="h-3.5 w-3.5 text-cyber-red" /><span>Servidores &amp; Salud</span></span>
          <span className="text-[9px] px-1.5 py-0.5 bg-cyber-red/20 border border-cyber-red/50 text-cyber-red font-tech uppercase">LIVE</span>
        </button>
      )}
      {(isAdmin || isAnalyst) && onOpenAnalytics && (
        <button type="button" onClick={() => { onOpenAnalytics(); onClose(); }} className={adminBtnCls} title="Telemetría y Analítica de Inferencia">
          <span className="flex items-center gap-2"><BarChart3 className="h-3.5 w-3.5 text-cyber-red" /><span>Telemetría / Analítica</span></span>
          <span className="text-[9px] px-1.5 py-0.5 bg-cyber-red/20 border border-cyber-red/50 text-cyber-red font-tech uppercase">HUD</span>
        </button>
      )}
    </nav>

    <div className="flex-1 min-h-0 flex flex-col">
      <SidebarSessions
        conversations={conversations}
        activeId={activeConversationId}
        onSelect={(c) => { onSelectConversation?.(c); onClose(); }}
        onDelete={onDeleteConversation}
        onRename={onRenameConversation}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />
    </div>
  </div>
);
