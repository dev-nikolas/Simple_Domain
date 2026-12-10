/**
 * Simple Domain — Secciones Modulares de SettingsPopover (Material 3 Dark)
 */

import React from 'react';
import {
  Activity,
  BookOpen,
  CreditCard,
  LogOut,
  Package,
  Plug,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';

interface SettingsPopoverContentProps {
  userName?: string;
  userEmail: string;
  roleLabel: string;
  isAdmin: boolean;
  effectiveActive: boolean;
  devMode: boolean;
  onToggleDevMode: () => void;
  onTokenUsageClick: () => void;
  onClose: () => void;
  onOpenAdmin?: () => void;
  onOpenConnectors?: () => void;
  onOpenSkills?: () => void;
  onOpenPlans?: () => void;
  onOpenVersions?: () => void;
  onLogout?: () => void;
}

const itemBtnCls =
  'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-gray-200 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer text-left';

export const SettingsPopoverContent: React.FC<SettingsPopoverContentProps> = ({
  userName,
  userEmail,
  roleLabel,
  isAdmin,
  effectiveActive,
  onTokenUsageClick,
  onClose,
  onOpenAdmin,
  onOpenConnectors,
  onOpenSkills,
  onOpenPlans,
  onOpenVersions,
  onLogout,
}) => (
  <div className="font-sans">
    <div className="px-3 py-2.5 mb-2 rounded-xl bg-white/[0.04] border border-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-white truncate">{userName}</span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
            isAdmin
              ? 'bg-[#9e2a3b]/25 text-[#f29aa6] border border-[#b83244]/40'
              : 'bg-white/[0.06] text-gray-300 border border-white/10'
          }`}
        >
          {roleLabel}
        </span>
      </div>
      {userEmail && <div className="text-[11px] text-gray-400 truncate mt-0.5">{userEmail}</div>}
    </div>

    <div className="py-1">
      <div className="text-[11px] font-medium text-gray-400 px-3 mb-1">Cuenta</div>
      <div className="flex flex-col gap-0.5">
        <div className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] text-gray-300">
          <span className="flex items-center gap-2.5">
            {effectiveActive ? (
              <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <UserX className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>Estado</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
              effectiveActive
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {effectiveActive ? 'Activa' : 'Inactiva'}
          </span>
        </div>

        <button type="button" onClick={onTokenUsageClick} className={itemBtnCls}>
          <Activity className="w-4 h-4 text-[#cf475a] shrink-0" />
          <span>Consumo de tokens</span>
        </button>

        {isAdmin && onOpenAdmin && (
          <button
            type="button"
            onClick={() => { onOpenAdmin(); onClose(); }}
            className={itemBtnCls}
          >
            <ShieldCheck className="w-4 h-4 text-[#cf475a] shrink-0" />
            <span>Panel de Administración</span>
          </button>
        )}
      </div>
    </div>

    <div className="my-1.5 border-t border-white/10" />

    <div className="py-1">
      <div className="text-[11px] font-medium text-gray-400 px-3 mb-1">Herramientas</div>
      <div className="flex flex-col gap-0.5">
        {isAdmin && onOpenConnectors && (
          <button
            type="button"
            onClick={() => { onOpenConnectors(); onClose(); }}
            className={itemBtnCls}
          >
            <Plug className="w-4 h-4 text-[#cf475a] shrink-0" />
            <span>Conectores</span>
          </button>
        )}
        {onOpenSkills && (
          <button
            type="button"
            onClick={() => { onOpenSkills(); onClose(); }}
            className={itemBtnCls}
          >
            <BookOpen className="w-4 h-4 text-[#cf475a] shrink-0" />
            <span>Skills</span>
          </button>
        )}
        {!isAdmin && onOpenPlans && (
          <button
            type="button"
            onClick={() => { onOpenPlans(); onClose(); }}
            className={itemBtnCls}
          >
            <CreditCard className="w-4 h-4 text-[#cf475a] shrink-0" />
            <span>Planes y Suscripción</span>
          </button>
        )}
        {isAdmin && onOpenVersions && (
          <button
            type="button"
            onClick={() => { onOpenVersions(); onClose(); }}
            className={itemBtnCls}
          >
            <Package className="w-4 h-4 text-[#cf475a] shrink-0" />
            <span>Versiones</span>
          </button>
        )}
      </div>
    </div>

    <div className="mt-1.5 pt-1.5 border-t border-white/10">
      <button
        type="button"
        onClick={() => { onLogout?.(); onClose(); }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-red-300 hover:text-white hover:bg-[#9e2a3b]/25 transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4 text-[#cf475a] shrink-0" />
        <span>Cerrar sesión</span>
      </button>
    </div>
  </div>
);
