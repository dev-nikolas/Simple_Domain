/**
 * Simple Domain — Expanded Navigation Drawer (Material 3 Dark)
 */

import React from 'react';
import {
  BarChart3,
  BookOpen,
  Cpu,
  CreditCard,
  Package,
  PanelLeftClose,
  Plug,
  Plus,
  Server,
  Users,
} from 'lucide-react';
import { Conversation } from '../../types/conversations';
import { SidebarSessions } from './SidebarSessions';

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
  onOpenConnectors?: () => void;
  onOpenSkills?: () => void;
  onOpenPlans?: () => void;
  onOpenVersions?: () => void;
  onOpenAdmin?: () => void;
  onOpenServers?: () => void;
  onOpenAnalytics?: () => void;
  onDeleteConversation?: (id: string, t: string) => void;
  onRenameConversation?: (id: string, newTitle: string) => void;
}

const navBtnCls =
  'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-gray-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer text-left';

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  isAdmin,
  isAnalyst,
  onClose,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onOpenModels,
  installedModelsCount,
  onOpenConnectors,
  onOpenSkills,
  onOpenPlans,
  onOpenVersions,
  onOpenAdmin,
  onOpenServers,
  onOpenAnalytics,
  onDeleteConversation,
  onRenameConversation,
}) => (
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
        title="Colapsar panel lateral"
        aria-label="Colapsar panel"
      >
        <PanelLeftClose className="h-4 w-4" />
      </button>
    </div>

    <div className="mb-3 shrink-0">
      <button
        type="button"
        onClick={() => { onNewConversation?.(); onClose(); }}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white transition-colors cursor-pointer text-[13px] font-medium shadow-sm"
        title="Iniciar nueva conversación"
      >
        <Plus className="h-4 w-4" />
        <span>Nueva conversación</span>
      </button>
    </div>

    <nav className="mb-3 flex flex-col gap-0.5 shrink-0" aria-label="Navegación principal">
      {onOpenModels && (
        <button
          type="button"
          onClick={() => { onOpenModels(); onClose(); }}
          className={`${navBtnCls} justify-between`}
          title="Gestionar, descargar y convertir modelos"
        >
          <span className="flex items-center gap-2.5">
            <Cpu className="h-4 w-4 text-[#cf475a]" />
            <span>Modelos de IA</span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-gray-300 text-[11px] font-medium">
            {installedModelsCount}
          </span>
        </button>
      )}
      {isAdmin && onOpenConnectors && (
        <button
          type="button"
          onClick={() => { onOpenConnectors(); onClose(); }}
          className={navBtnCls}
          title="Conectores y herramientas MCP"
        >
          <Plug className="h-4 w-4 text-[#cf475a]" />
          <span>Conectores</span>
        </button>
      )}
      {onOpenSkills && (
        <button
          type="button"
          onClick={() => { onOpenSkills(); onClose(); }}
          className={navBtnCls}
          title="Skills e instrucciones personalizadas"
        >
          <BookOpen className="h-4 w-4 text-[#cf475a]" />
          <span>Skills</span>
        </button>
      )}
      {!isAdmin && !isAnalyst && onOpenPlans && (
        <button
          type="button"
          onClick={() => { onOpenPlans(); onClose(); }}
          className={navBtnCls}
          title="Planes Cloud & RELIC Local Desktop"
        >
          <CreditCard className="h-4 w-4 text-[#cf475a]" />
          <span>Planes &amp; Desktop</span>
        </button>
      )}
      {isAdmin && onOpenVersions && (
        <button
          type="button"
          onClick={() => { onOpenVersions(); onClose(); }}
          className={navBtnCls}
          title="Versiones de Plataforma"
        >
          <Package className="h-4 w-4 text-[#cf475a]" />
          <span>Versiones</span>
        </button>
      )}
      {isAdmin && onOpenAdmin && (
        <button
          type="button"
          onClick={() => { onOpenAdmin(); onClose(); }}
          className={navBtnCls}
          title="Gestión de Usuarios y Políticas"
        >
          <Users className="h-4 w-4 text-[#cf475a]" />
          <span>Panel Admin</span>
        </button>
      )}
      {isAdmin && onOpenServers && (
        <button
          type="button"
          onClick={() => { onOpenServers(); onClose(); }}
          className={navBtnCls}
          title="Monitoreo de Servidores y Salud"
        >
          <Server className="h-4 w-4 text-[#cf475a]" />
          <span>Servidores y Salud</span>
        </button>
      )}
      {(isAdmin || isAnalyst) && onOpenAnalytics && (
        <button
          type="button"
          onClick={() => { onOpenAnalytics(); onClose(); }}
          className={navBtnCls}
          title="Telemetría y Analítica de Inferencia"
        >
          <BarChart3 className="h-4 w-4 text-[#cf475a]" />
          <span>Analítica</span>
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
      />
    </div>
  </div>
);
