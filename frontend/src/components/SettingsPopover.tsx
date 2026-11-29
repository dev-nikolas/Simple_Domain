/**
 * Simple Domain — SettingsPopover (Angular Cyberpunk HUD Frame)
 * Floating tactical popover above the sidebar footer with Cuenta, Preferencias, and Sesión sections.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Brain,
  Code2,
  LogOut,
  Moon,
  Package,
  ShieldCheck,
  UserCheck,
  UserX,
  CreditCard,
} from 'lucide-react';

export interface SettingsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  userRole?: 'admin' | 'analyst' | 'user' | string;
  isAccountActive?: boolean;
  isCollapsedRail?: boolean;
  onOpenModels?: () => void;
  onOpenAnalytics?: () => void;
  onOpenAdmin?: () => void;
  onOpenAbilities?: () => void;
  onOpenMemory?: () => void;
  onOpenPlans?: () => void;
  onLogout?: () => void;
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

const DEV_MODE_STORAGE_KEY = 'relic_dev_mode';

export const SettingsPopover: React.FC<SettingsPopoverProps> = ({
  isOpen,
  onClose,
  userName = 'Operador Local',
  userEmail = '',
  userRole = 'user',
  isAccountActive = true,
  isCollapsedRail = false,
  onOpenModels,
  onOpenAnalytics,
  onOpenAdmin,
  onOpenAbilities,
  onOpenMemory,
  onOpenPlans,
  onLogout,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [devMode, setDevMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DEV_MODE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleDevMode = () => {
    const next = !devMode;
    setDevMode(next);
    try {
      localStorage.setItem(DEV_MODE_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleTokenUsageClick = () => {
    if (onOpenAnalytics) {
      onOpenAnalytics();
    } else if (onOpenModels) {
      onOpenModels();
    }
    onClose();
  };

  const isAdmin = userRole === 'admin';
  const effectiveActive = isAdmin || Boolean(isAccountActive);
  const roleLabel = formatRoleLabel(userRole);

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Configuración de cuenta y preferencias"
      className={`absolute z-50 rounded-none cut-corner-sm bg-[#0b0d14] border border-[#232736] border-t-2 border-t-cyber-red shadow-2xl shadow-black/90 p-2.5 text-xs text-gray-200 font-mono ${
        isCollapsedRail
          ? 'left-full bottom-2 ml-2 w-72'
          : 'bottom-full left-2 right-2 mb-2'
      }`}
    >
      {/* Header: Usuario, Email y Rol */}
      <div className="px-2.5 py-2 mb-2 bg-[#050508] border border-[#232736] cut-corner-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white truncate">
            {userName}
          </span>
          <span
            className={`px-1.5 py-0.5 text-[10px] font-tech uppercase tracking-wider border shrink-0 ${
              isAdmin
                ? 'bg-cyber-red/20 text-cyber-red border-cyber-red'
                : 'bg-[#0b0d14] text-gray-300 border-[#232736]'
            }`}
          >
            {roleLabel}
          </span>
        </div>
        {userEmail && (
          <div className="text-[11px] text-gray-400 truncate mt-0.5 font-mono">
            {userEmail}
          </div>
        )}
      </div>

      {/* Sección: Cuenta */}
      <div className="px-1 py-1">
        <div className="text-[10px] font-tech uppercase tracking-widest text-cyber-red mb-1.5 px-1">
          /// CUENTA & TELEMETRÍA
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#050508] border border-[#232736] text-gray-300 cut-corner-xs">
            <span className="flex items-center gap-2">
              {effectiveActive ? (
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <UserX className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>Estado</span>
            </span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-tech uppercase tracking-wider border ${
                effectiveActive
                  ? 'bg-emerald-950/60 text-emerald-400 border-emerald-500/40'
                  : 'bg-amber-950/60 text-amber-400 border-amber-500/40'
              }`}
            >
              {effectiveActive ? 'CUENTA ACTIVA' : 'CUENTA INACTIVA'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleTokenUsageClick}
            className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#050508] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 transition-colors cursor-pointer cut-corner-xs"
          >
            <span className="flex items-center gap-2">
              <Activity className="w-3.5 h-3.5 text-cyber-red" />
              <span>Consumo de tokens</span>
            </span>
            <span className="text-[10px] font-tech text-cyber-red uppercase">[VER]</span>
          </button>

          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={() => {
                onOpenAdmin();
                onClose();
              }}
              className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#050508] hover:bg-cyber-red/15 border border-cyber-red/50 hover:border-cyber-red text-gray-100 transition-colors cursor-pointer cut-corner-xs"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-cyber-red" />
                <span>Panel de Administración</span>
              </span>
              <span className="text-[9px] font-tech text-cyber-red uppercase">[ADMIN]</span>
            </button>
          )}
        </div>
      </div>

      <div className="my-1.5 border-t border-[#232736]" />

      {/* Sección: Preferencias */}
      <div className="px-1 py-1">
        <div className="text-[10px] font-tech uppercase tracking-widest text-cyber-red mb-1.5 px-1">
          /// PREFERENCIAS
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#050508] border border-[#232736] text-gray-300 cut-corner-xs">
            <span className="flex items-center gap-2">
              <Moon className="w-3.5 h-3.5 text-cyber-red" />
              <span>Tema HUD</span>
            </span>
            <span className="text-[10px] font-tech uppercase text-gray-300 bg-[#0b0d14] border border-[#232736] px-1.5 py-0.5">
              CYBER-DARK
            </span>
          </div>

          <button
            type="button"
            onClick={toggleDevMode}
            role="switch"
            aria-checked={devMode}
            className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#050508] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 transition-colors cursor-pointer cut-corner-xs"
          >
            <span className="flex items-center gap-2">
              <Code2 className="w-3.5 h-3.5 text-cyber-red" />
              <span>Modo Desarrollador</span>
            </span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-tech uppercase border ${
                devMode
                  ? 'bg-cyber-red/20 border-cyber-red text-cyber-red'
                  : 'bg-[#0b0d14] border-[#232736] text-gray-500'
              }`}
            >
              {devMode ? 'ON' : 'OFF'}
            </span>
          </button>

          {onOpenAbilities && (
            <button
              type="button"
              onClick={() => {
                onOpenAbilities();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-[#050508] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 transition-colors cursor-pointer cut-corner-xs"
            >
              <Package className="w-3.5 h-3.5 text-cyber-red" />
              <span>Cartuchos / Habilidades</span>
            </button>
          )}
        </div>
      </div>

      <div className="my-1.5 border-t border-[#232736]" />

      {/* Sección: Sesión */}
      <div className="px-1 py-1">
        <div className="text-[10px] font-tech uppercase tracking-widest text-cyber-red mb-1.5 px-1">
          /// SESIÓN & SISTEMA
        </div>
        <div className="flex flex-col gap-1.5">
          {onOpenMemory && (
            <button
              type="button"
              onClick={() => {
                onOpenMemory();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-[#050508] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 transition-colors cursor-pointer cut-corner-xs"
            >
              <Brain className="w-3.5 h-3.5 text-cyber-red" />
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
              className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-[#050508] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 transition-colors cursor-pointer cut-corner-xs"
            >
              <CreditCard className="w-3.5 h-3.5 text-cyber-red" />
              <span>Planes y Suscripción</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onLogout?.();
              onClose();
            }}
            className="w-full flex items-center justify-between px-2.5 py-2 mt-0.5 bg-cyber-red/15 hover:bg-cyber-red/30 border border-cyber-red text-white transition-colors cursor-pointer cut-corner-xs font-tech uppercase tracking-wider text-xs font-bold"
          >
            <span className="flex items-center gap-2">
              <LogOut className="w-3.5 h-3.5 text-cyber-red" />
              <span>[-&gt; CERRAR SESIÓN]</span>
            </span>
            <span className="text-[10px] text-cyber-red">EXIT</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsPopover;
