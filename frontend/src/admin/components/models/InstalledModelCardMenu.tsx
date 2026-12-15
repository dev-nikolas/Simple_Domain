/**
 * Simple Domain — Menú contextual de acciones secundarias por modelo instalado.
 */

import React from 'react';
import { Flame, MoreHorizontal, Play, RotateCcw, Sliders, Trash2 } from 'lucide-react';
import { Button } from '../../../components/ui';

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
    <Button
      variant={isMenuOpen || isEditorOpen ? 'secondary' : 'ghost'}
      size="sm"
      iconOnly
      onClick={onToggleMenu}
      aria-haspopup="menu"
      aria-expanded={isMenuOpen}
      aria-label="Más opciones del modelo"
      title="Más opciones"
    >
      <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
    </Button>

    {isMenuOpen && (
      <div
        role="menu"
        className="absolute right-0 mt-2 w-60 rounded-card bg-relic-surface-2 border border-relic-border-strong py-1 z-40 font-sans text-sm shadow-cyber-panel"
      >
        <button
          type="button"
          role="menuitem"
          onClick={onOpenCustomEditor}
          className="w-full min-h-[36px] px-3 py-2 text-left text-relic-text hover:bg-relic-surface-hover flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
        >
          <Sliders className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
          <span>{isEditorOpen ? 'Cerrar personalización' : 'Personalizar este modelo'}</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={onResetToGlobal}
          className="w-full min-h-[36px] px-3 py-2 text-left text-relic-text hover:bg-relic-surface-hover flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
        >
          <RotateCcw className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
          <span>Usar configuración global</span>
        </button>

        {isActive && hasWarmup && onWarmup && (
          <button
            type="button"
            role="menuitem"
            disabled={isWarmingUp}
            onClick={() => { onCloseMenu(); onWarmup(); }}
            className="w-full min-h-[36px] px-3 py-2 text-left text-relic-text hover:bg-relic-surface-hover flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
          >
            <Flame className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
            <span>{isWarmingUp ? 'Precargando…' : 'Precargar modelo'}</span>
          </button>
        )}

        {!isActive && (
          <button
            type="button"
            role="menuitem"
            disabled={isSwitching}
            onClick={() => { onCloseMenu(); onActivate(); }}
            className="w-full min-h-[36px] px-3 py-2 text-left text-relic-text hover:bg-relic-surface-hover flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
          >
            <Play className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
            <span>Activar en chat</span>
          </button>
        )}

        {!isActive && hasDelete && (
          <div className="my-1 pt-1 border-t border-relic-border">
            <button
              type="button"
              role="menuitem"
              disabled={isSwitching}
              onClick={() => { onCloseMenu(); onRequestDelete(); }}
              className="w-full min-h-[36px] px-3 py-2 text-left text-relic-danger hover:bg-relic-danger-subtle flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Eliminar modelo</span>
            </button>
          </div>
        )}
      </div>
    )}
  </div>
);
