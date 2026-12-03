/**
 * Simple Domain — Secciones Modulares de SettingsPopover
 */

import React from 'react';
import { Activity, Brain, Code2, CreditCard, LogOut, Moon, Package, ShieldCheck, UserCheck, UserX } from 'lucide-react';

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
  onOpenAbilities?: () => void;
  onOpenMemory?: () => void;
  onOpenPlans?: () => void;
  onOpenVersions?: () => void;
  onLogout?: () => void;
}

const itemBtnCls = 'w-full flex items-center gap-2 px-2.5 py-1.5 bg-[#050508] hover:bg-[#121622] border border-[#232736] hover:border-cyber-red/60 text-gray-200 transition-colors cursor-pointer cut-corner-xs';

export const SettingsPopoverContent: React.FC<SettingsPopoverContentProps> = ({
  userName, userEmail, roleLabel, isAdmin, effectiveActive, devMode,
  onToggleDevMode, onTokenUsageClick, onClose, onOpenAdmin, onOpenAbilities,
  onOpenMemory, onOpenPlans, onOpenVersions, onLogout,
}) => (
  <>
    <div className="px-2.5 py-2 mb-2 bg-[#050508] border border-[#232736] cut-corner-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-white truncate">{userName}</span>
        <span className={`px-1.5 py-0.5 text-[10px] font-tech uppercase tracking-wider border shrink-0 ${isAdmin ? 'bg-cyber-red/20 text-cyber-red border-cyber-red' : 'bg-[#0b0d14] text-gray-300 border-[#232736]'}`}>
          {roleLabel}
        </span>
      </div>
      {userEmail && <div className="text-[11px] text-gray-400 truncate mt-0.5 font-mono">{userEmail}</div>}
    </div>

    <div className="px-1 py-1">
      <div className="text-[10px] font-tech uppercase tracking-widest text-cyber-red mb-1.5 px-1">/// CUENTA & TELEMETRÍA</div>
      <div className="flex flex-col gap-1.5">
        <div className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#050508] border border-[#232736] text-gray-300 cut-corner-xs">
          <span className="flex items-center gap-2">
            {effectiveActive ? <UserCheck className="w-3.5 h-3.5 text-emerald-400" /> : <UserX className="w-3.5 h-3.5 text-amber-400" />}
            <span>Estado</span>
          </span>
          <span className={`px-1.5 py-0.5 text-[10px] font-tech uppercase tracking-wider border ${effectiveActive ? 'bg-emerald-950/60 text-emerald-400 border-emerald-500/40' : 'bg-amber-950/60 text-amber-400 border-amber-500/40'}`}>
            {effectiveActive ? 'CUENTA ACTIVA' : 'CUENTA INACTIVA'}
          </span>
        </div>

        <button type="button" onClick={onTokenUsageClick} className={`${itemBtnCls} justify-between`}>
          <span className="flex items-center gap-2"><Activity className="w-3.5 h-3.5 text-cyber-red" /><span>Consumo de tokens</span></span>
          <span className="text-[10px] font-tech text-cyber-red uppercase">[VER]</span>
        </button>

        {isAdmin && onOpenAdmin && (
          <button
            type="button"
            onClick={() => { onOpenAdmin(); onClose(); }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#050508] hover:bg-cyber-red/15 border border-cyber-red/50 hover:border-cyber-red text-gray-100 transition-colors cursor-pointer cut-corner-xs"
          >
            <span className="flex items-center gap-2"><ShieldCheck className="w-3.5 h-3.5 text-cyber-red" /><span>Panel de Administración</span></span>
            <span className="text-[9px] font-tech text-cyber-red uppercase">[ADMIN]</span>
          </button>
        )}
      </div>
    </div>

    <div className="my-1.5 border-t border-[#232736]" />

    <div className="px-1 py-1">
      <div className="text-[10px] font-tech uppercase tracking-widest text-cyber-red mb-1.5 px-1">/// PREFERENCIAS</div>
      <div className="flex flex-col gap-1.5">
        <div className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#050508] border border-[#232736] text-gray-300 cut-corner-xs">
          <span className="flex items-center gap-2"><Moon className="w-3.5 h-3.5 text-cyber-red" /><span>Tema HUD</span></span>
          <span className="text-[10px] font-tech uppercase text-gray-300 bg-[#0b0d14] border border-[#232736] px-1.5 py-0.5">CYBER-DARK</span>
        </div>

        <button type="button" onClick={onToggleDevMode} role="switch" aria-checked={devMode} className={`${itemBtnCls} justify-between`}>
          <span className="flex items-center gap-2"><Code2 className="w-3.5 h-3.5 text-cyber-red" /><span>Modo Desarrollador</span></span>
          <span className={`px-1.5 py-0.5 text-[10px] font-tech uppercase border ${devMode ? 'bg-cyber-red/20 border-cyber-red text-cyber-red' : 'bg-[#0b0d14] border-[#232736] text-gray-500'}`}>
            {devMode ? 'ON' : 'OFF'}
          </span>
        </button>

        {onOpenAbilities && (
          <button type="button" onClick={() => { onOpenAbilities(); onClose(); }} className={itemBtnCls}>
            <Package className="w-3.5 h-3.5 text-cyber-red" /><span>Cartuchos / Habilidades</span>
          </button>
        )}
      </div>
    </div>

    <div className="my-1.5 border-t border-[#232736]" />

    <div className="px-1 py-1">
      <div className="text-[10px] font-tech uppercase tracking-widest text-cyber-red mb-1.5 px-1">/// SESIÓN & SISTEMA</div>
      <div className="flex flex-col gap-1.5">
        {onOpenMemory && (
          <button type="button" onClick={() => { onOpenMemory(); onClose(); }} className={itemBtnCls}>
            <Brain className="w-3.5 h-3.5 text-cyber-red" /><span>Memoria Episódica</span>
          </button>
        )}
        {!isAdmin && onOpenPlans && (
          <button type="button" onClick={() => { onOpenPlans(); onClose(); }} className={itemBtnCls}>
            <CreditCard className="w-3.5 h-3.5 text-cyber-red" /><span>Planes y Suscripción</span>
          </button>
        )}
        {isAdmin && onOpenVersions && (
          <button type="button" onClick={() => { onOpenVersions(); onClose(); }} className={itemBtnCls}>
            <Package className="w-3.5 h-3.5 text-cyber-red" /><span>Versiones</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => { onLogout?.(); onClose(); }}
          className="w-full flex items-center justify-between px-2.5 py-2 mt-0.5 bg-cyber-red/15 hover:bg-cyber-red/30 border border-cyber-red text-white transition-colors cursor-pointer cut-corner-xs font-tech uppercase tracking-wider text-xs font-bold"
        >
          <span className="flex items-center gap-2"><LogOut className="w-3.5 h-3.5 text-cyber-red" /><span>[-&gt; CERRAR SESIÓN]</span></span>
          <span className="text-[10px] text-cyber-red">EXIT</span>
        </button>
      </div>
    </div>
  </>
);
