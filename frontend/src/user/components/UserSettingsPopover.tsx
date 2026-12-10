/**
 * Simple Domain — Popover de Perfil para Usuario Final (Material 3 Dark)
 * Muestra identidad del usuario, accesos limpios y Cerrar sesión (sin Conectores ni Panel Admin).
 */

import React, { useEffect, useRef } from 'react';
import { Activity, BookOpen, Cpu, LogOut, User as UserIcon } from 'lucide-react';

export interface UserSettingsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  isCollapsedRail?: boolean;
  onOpenModels: () => void;
  onOpenConnectors: () => void;
  onOpenSkills: () => void;
  onOpenAnalytics: () => void;
  onLogout: () => void;
}

const itemBtnCls =
  'w-full px-3 py-2 rounded-xl hover:bg-white/[0.06] text-left text-[13px] text-gray-200 hover:text-white flex items-center gap-2.5 cursor-pointer transition-colors';

export const UserSettingsPopover: React.FC<UserSettingsPopoverProps> = ({
  isOpen,
  onClose,
  userName,
  userEmail,
  isCollapsedRail = false,
  onOpenModels,
  onOpenSkills,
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
      className={`absolute z-50 rounded-2xl bg-surface-alt2 border border-white/10 shadow-cyber-panel p-2.5 text-xs text-gray-200 font-sans max-h-[calc(100vh-2rem)] overflow-y-auto animate-m3-slide-right ${
        isCollapsedRail
          ? 'left-full bottom-2 ml-3 w-64'
          : 'bottom-full left-2 right-2 mb-2 sm:left-full sm:right-auto sm:bottom-2 sm:ml-3 sm:mb-0 sm:w-64'
      }`}
    >
      <div className="px-3 py-2.5 mb-2 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-accent-muted/20 border border-accent/40 flex items-center justify-center shrink-0">
            <UserIcon className="w-4 h-4 text-accent-hover" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-white truncate">{displayName}</div>
            {userEmail && <div className="text-[11px] text-gray-400 truncate">{userEmail}</div>}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          onClick={() => { onOpenModels(); onClose(); }}
          className={itemBtnCls}
        >
          <Cpu className="w-4 h-4 text-accent-hover shrink-0" />
          <span>Modelos de IA</span>
        </button>
        <button
          type="button"
          onClick={() => { onOpenSkills(); onClose(); }}
          className={itemBtnCls}
        >
          <BookOpen className="w-4 h-4 text-accent-hover shrink-0" />
          <span>Skills</span>
        </button>
        <button
          type="button"
          onClick={() => { onOpenAnalytics(); onClose(); }}
          className={itemBtnCls}
        >
          <Activity className="w-4 h-4 text-accent-hover shrink-0" />
          <span>Consumo de tokens</span>
        </button>
      </div>

      <div className="mt-2 pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={() => { onLogout(); onClose(); }}
          className="w-full px-3 py-2 rounded-xl text-left text-[13px] font-medium text-red-300 hover:text-white hover:bg-accent-muted/25 flex items-center gap-2.5 cursor-pointer transition-colors"
        >
          <LogOut className="w-4 h-4 text-accent-hover shrink-0" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );
};

export default UserSettingsPopover;
