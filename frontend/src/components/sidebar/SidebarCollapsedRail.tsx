/**
 * Simple Domain — Collapsed Navigation Rail (Material 3 Dark)
 */

import React from 'react';
import {
  BookOpen,
  Cpu,
  CreditCard,
  Package,
  PanelLeftOpen,
  Plug,
  Plus,
  Server,
  Users,
} from 'lucide-react';

interface SidebarCollapsedRailProps {
  isAdmin: boolean;
  isAnalyst: boolean;
  onOpen?: () => void;
  onNewConversation?: () => void;
  onOpenModels?: () => void;
  onOpenConnectors?: () => void;
  onOpenSkills?: () => void;
  onOpenPlans?: () => void;
  onOpenVersions?: () => void;
  onOpenAdmin?: () => void;
  onOpenServers?: () => void;
}

const railBtnCls =
  'w-10 h-10 rounded-xl bg-transparent hover:bg-white/[0.07] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer';

export const SidebarCollapsedRail: React.FC<SidebarCollapsedRailProps> = ({
  isAdmin,
  isAnalyst,
  onOpen,
  onNewConversation,
  onOpenModels,
  onOpenConnectors,
  onOpenSkills,
  onOpenPlans,
  onOpenVersions,
  onOpenAdmin,
  onOpenServers,
}) => (
  <div className="flex-1 flex flex-col items-center py-3 gap-1.5">
    <button
      type="button"
      onClick={() => onOpen?.()}
      className="w-10 h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-gray-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
      title="Expandir menú lateral"
      aria-label="Abrir panel lateral"
    >
      <PanelLeftOpen className="w-4 h-4" />
    </button>

    <div className="w-6 border-t border-white/10 my-1" />

    <button
      type="button"
      onClick={() => onNewConversation?.()}
      className="w-10 h-10 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white flex items-center justify-center transition-colors cursor-pointer shadow-sm"
      title="Nueva conversación"
      aria-label="Nueva conversación"
    >
      <Plus className="h-4 w-4" />
    </button>

    {onOpenModels && (
      <button
        type="button"
        onClick={() => onOpenModels()}
        className={railBtnCls}
        title="Modelos de IA"
        aria-label="Modelos"
      >
        <Cpu className="h-4 w-4" />
      </button>
    )}

    {isAdmin && onOpenConnectors && (
      <button
        type="button"
        onClick={() => onOpenConnectors()}
        className={railBtnCls}
        title="Conectores"
        aria-label="Conectores"
      >
        <Plug className="h-4 w-4" />
      </button>
    )}

    {onOpenSkills && (
      <button
        type="button"
        onClick={() => onOpenSkills()}
        className={railBtnCls}
        title="Skills"
        aria-label="Skills"
      >
        <BookOpen className="h-4 w-4" />
      </button>
    )}

    {!isAdmin && !isAnalyst && onOpenPlans && (
      <button
        type="button"
        onClick={() => onOpenPlans()}
        className={railBtnCls}
        title="Planes & Desktop"
        aria-label="Planes y Suscripción"
      >
        <CreditCard className="h-4 w-4" />
      </button>
    )}

    {isAdmin && onOpenVersions && (
      <button
        type="button"
        onClick={() => onOpenVersions()}
        className={railBtnCls}
        title="Versiones de Plataforma"
        aria-label="Versiones"
      >
        <Package className="h-4 w-4" />
      </button>
    )}

    {isAdmin && onOpenAdmin && (
      <button
        type="button"
        onClick={() => onOpenAdmin()}
        className="w-10 h-10 rounded-xl bg-[#9e2a3b]/15 hover:bg-[#9e2a3b]/25 text-[#f29aa6] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        title="Panel de Administración"
        aria-label="Usuarios y Políticas"
      >
        <Users className="h-4 w-4" />
      </button>
    )}

    {isAdmin && onOpenServers && (
      <button
        type="button"
        onClick={() => onOpenServers()}
        className="w-10 h-10 rounded-xl bg-[#9e2a3b]/15 hover:bg-[#9e2a3b]/25 text-[#f29aa6] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        title="Servidores y Salud"
        aria-label="Servidores y Salud"
      >
        <Server className="h-4 w-4" />
      </button>
    )}
  </div>
);
