/**
 * Simple Domain — Popover de Perfil para Usuario Final (Estilo RELIC HUD)
 * Solo muestra Usuario, accesos limpios y Cerrar sesión (sin Admin, Versiones, Estado, Tema HUD, Modo Dev ni Cartuchos).
 */

import React, { useEffect, useRef } from 'react';
import { Activity, Brain, Cpu, LogOut, Sparkles, User as UserIcon } from 'lucide-react';

export interface UserSettingsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  isCollapsedRail?: boolean;
  onOpenModels: () => void;
  onOpenAbilities: () => void;
  onOpenMemory: () => void;
  onOpenAnalytics: () => void;
  onLogout: () => void;
}

export const UserSettingsPopover: React.FC<UserSettingsPopoverProps> = ({
  isOpen,
  onClose,
  userName,
  userEmail,
  isCollapsedRail = false,
  onOpenModels,
  onOpenAbilities,
  onOpenMemory,
  onOpenAnalytics,
  onLogout,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayName = userName && userName.trim() ? userName : 'Usuario';

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Menú de usuario"
      className={`absolute z-50 rounded-none cut-corner-sm bg-[#0b0d14] border border-[#232736] border-t-2 border-t-cyber-red shadow-2xl shadow-black/90 p-2.5 text-xs text-gray-200 font-mono max-h-[calc(100vh-2rem)] overflow-y-auto ${
        isCollapsedRail
          ? 'left-full bottom-2 ml-2 w-64'
          : 'bottom-full left-2 right-2 mb-2 sm:left-full sm:right-auto sm:bottom-2 sm:ml-2 sm:mb-0 sm:w-64'
      }`}
    >
      <div className="px-2.5 py-2 mb-2.5 bg-[#080a10] border border-[#1d2130] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <UserIcon className="w-4 h-4 text-cyber-red shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{displayName}</div>
            {userEmail && <div className="text-[10px] text-gray-400 truncate">{userEmail}</div>}
          </div>
        </div>
        <span className="px-1.5 py-0.5 border border-[#2d334a] bg-[#121521] text-[10px] uppercase tracking-wider text-gray-300 shrink-0">
          USUARIO
        </span>
      </div>

      <div className="space-y-1">
        <button
          type="button"
          onClick={() => { onOpenModels(); onClose(); }}
          className="w-full px-2.5 py-2 bg-[#080a10] hover:bg-[#131622] border border-[#1d2130] hover:border-cyber-red text-left text-gray-200 flex items-center gap-2 cursor-pointer transition-colors"
        >
          <Cpu className="w-3.5 h-3.5 text-cyber-red shrink-0" />
          <span>Modelos de IA</span>
        </button>
        <button
          type="button"
          onClick={() => { onOpenAbilities(); onClose(); }}
          className="w-full px-2.5 py-2 bg-[#080a10] hover:bg-[#131622] border border-[#1d2130] hover:border-cyber-red text-left text-gray-200 flex items-center gap-2 cursor-pointer transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-cyber-red shrink-0" />
          <span>Habilidades</span>
        </button>
        <button
          type="button"
          onClick={() => { onOpenMemory(); onClose(); }}
          className="w-full px-2.5 py-2 bg-[#080a10] hover:bg-[#131622] border border-[#1d2130] hover:border-cyber-red text-left text-gray-200 flex items-center gap-2 cursor-pointer transition-colors"
        >
          <Brain className="w-3.5 h-3.5 text-cyber-red shrink-0" />
          <span>Memoria</span>
        </button>
        <button
          type="button"
          onClick={() => { onOpenAnalytics(); onClose(); }}
          className="w-full px-2.5 py-2 bg-[#080a10] hover:bg-[#131622] border border-[#1d2130] hover:border-cyber-red text-left text-gray-200 flex items-center justify-between gap-2 cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-cyber-red shrink-0" />
            <span>Consumo de tokens</span>
          </span>
          <span className="text-[10px] text-cyber-red">[VER]</span>
        </button>
      </div>

      <div className="mt-2.5 pt-2 border-t border-[#1e2232]">
        <button
          type="button"
          onClick={() => { onLogout(); onClose(); }}
          className="w-full px-2.5 py-2 bg-[#16080c] hover:bg-cyber-red/20 border border-cyber-red/60 text-left text-red-200 flex items-center justify-between cursor-pointer transition-colors font-bold"
        >
          <span className="flex items-center gap-2">
            <LogOut className="w-3.5 h-3.5 text-cyber-red shrink-0" />
            <span>[→ CERRAR SESIÓN]</span>
          </span>
          <span className="text-[10px] text-cyber-red">EXIT</span>
        </button>
      </div>
    </div>
  );
};

export default UserSettingsPopover;
