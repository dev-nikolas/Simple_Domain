/**
 * Simple Domain — Menú contextual de acciones por modelo instalado.
 */

import React from 'react';
import { ChevronDown, Flame, Play, RotateCcw, Settings, Sliders, Trash2 } from 'lucide-react';

interface InstalledModelCardMenuProps {
  isMenuOpen: boolean;
  isEditorOpen: boolean;
  isActive: boolean;
  isSwitching: boolean;
  isWarmingUp: boolean;
  hasWarmup: boolean;
  hasDelete: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onOpenCustomEditor: () => void;
  onResetToGlobal: () => void;
  onWarmup?: () => void;
  onActivate: () => void;
  onRequestDelete: () => void;
}

export const InstalledModelCardMenu: React.FC<InstalledModelCardMenuProps> = ({
  isMenuOpen,
  isEditorOpen,
  isActive,
  isSwitching,
  isWarmingUp,
  hasWarmup,
  hasDelete,
  onToggleMenu,
  onCloseMenu,
  onOpenCustomEditor,
  onResetToGlobal,
  onWarmup,
  onActivate,
  onRequestDelete,
}) => (
  <div className="relative" onClick={(e) => e.stopPropagation()}>
    <button
      type="button"
      onClick={onToggleMenu}
      aria-haspopup="menu"
      aria-expanded={isMenuOpen}
      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-sans transition-all duration-200 cursor-pointer ${
        isMenuOpen || isEditorOpen
          ? 'bg-surface-hover border-accent/60 text-white'
          : 'bg-surface-elevated hover:bg-surface-hover border-white/10 text-gray-300 hover:text-white'
      }`}
      title="Opciones de este modelo"
    >
      <Settings className="w-3.5 h-3.5" />
      <ChevronDown className={`w-3 h-3 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />
    </button>

    {isMenuOpen && (
      <div role="menu" className="absolute right-0 mt-1.5 w-60 rounded-2xl bg-surface border border-white/10 shadow-2xl shadow-black/80 py-1.5 z-40 font-sans text-xs">
        <button type="button" role="menuitem" onClick={onOpenCustomEditor} className="w-full px-3.5 py-2 text-left text-gray-200 hover:bg-white/5 flex items-center gap-2 cursor-pointer">
          <Sliders className="w-3.5 h-3.5 text-accent-soft shrink-0" />
          <span>{isEditorOpen ? 'Cerrar personalización' : 'Personalizar este modelo'}</span>
        </button>
        <button type="button" role="menuitem" onClick={onResetToGlobal} className="w-full px-3 py-2 text-left text-gray-300 hover:bg-white/5 flex items-center gap-2 cursor-pointer">
          <RotateCcw className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <span>Usar configuración global</span>
        </button>
        {isActive && hasWarmup && onWarmup && (
          <button
            type="button"
            role="menuitem"
            disabled={isWarmingUp}
            onClick={() => { onCloseMenu(); onWarmup(); }}
            className="w-full px-3 py-2 text-left text-emerald-300 hover:bg-white/5 flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>{isWarmingUp ? 'Calentando…' : 'Recalentar en memoria'}</span>
          </button>
        )}
        {!isActive && (
          <button
            type="button"
            role="menuitem"
            disabled={isSwitching}
            onClick={() => { onCloseMenu(); onActivate(); }}
            className="w-full px-3 py-2 text-left text-gray-200 hover:bg-white/5 flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Activar en chat</span>
          </button>
        )}
        {!isActive && hasDelete && (
          <div className="my-1 border-t border-white/10">
            <button
              type="button"
              role="menuitem"
              disabled={isSwitching}
              onClick={() => { onCloseMenu(); onRequestDelete(); }}
              className="w-full px-3.5 py-2 text-left text-danger-soft hover:bg-accent-muted/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Eliminar modelo</span>
            </button>
          </div>
        )}
      </div>
    )}
  </div>
);
