/**
 * Simple Domain — Collapsed Angular HUD Rail (w-14)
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

    {onOpenConnectors && (
      <button
        type="button"
        onClick={() => onOpenConnectors()}
        className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-transparent hover:border-[#232736] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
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
        className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-transparent hover:border-[#232736] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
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
        className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-transparent hover:border-[#232736] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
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
        className="w-9 h-9 bg-[#0b0d14] hover:bg-[#141824] border border-transparent hover:border-[#232736] text-gray-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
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
        className="w-9 h-9 bg-[#0b0d14] hover:bg-cyber-red/15 border border-cyber-red/30 hover:border-cyber-red text-cyber-red flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
        title="Admin: Usuarios y Políticas"
        aria-label="Usuarios y Políticas"
      >
        <Users className="h-4 w-4" />
      </button>
    )}

    {isAdmin && onOpenServers && (
      <button
        type="button"
        onClick={() => onOpenServers()}
        className="w-9 h-9 bg-[#0b0d14] hover:bg-cyber-red/15 border border-cyber-red/30 hover:border-cyber-red text-cyber-red flex items-center justify-center transition-colors cursor-pointer cut-corner-xs"
        title="Servidores & Salud"
        aria-label="Servidores y Salud"
      >
        <Server className="h-4 w-4" />
      </button>
    )}
  </div>
);
