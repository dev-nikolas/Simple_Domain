import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useUiMode, type UiMode } from '../../context/UiModeContext';

interface UiModeToggleProps {
  className?: string;
  compact?: boolean;
}

/**
 * Toggle compacto de modo de interfaz.
 * - Simple: vista limpia para usuarios estándar (por defecto).
 * - Avanzado: muestra herramientas técnicas, logs e inspectores.
 * Persiste la preferencia en localStorage (`relic_ui_mode`).
 */
export const UiModeToggle: React.FC<UiModeToggleProps> = ({ className = '', compact = false }) => {
  const { mode, setMode } = useUiMode();

  const options: Array<{ value: UiMode; label: string; title: string }> = [
    { value: 'simple', label: 'Simple', title: 'Vista simple: oculta detalles técnicos' },
    { value: 'advanced', label: 'Avanzado', title: 'Vista avanzada: muestra herramientas y logs técnicos' },
  ];

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${className}`}
      role="group"
      aria-label="Modo de interfaz"
    >
      {!compact && (
        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-gray-500 select-none">
          <SlidersHorizontal className="w-3 h-3 text-gray-500" />
          <span>Vista</span>
        </span>
      )}
      <div className="inline-flex items-center rounded-none border border-[#232736] bg-[#0b0d14] p-0.5">
        {options.map((opt) => {
          const active = mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              title={opt.title}
              aria-pressed={active}
              onClick={() => setMode(opt.value)}
              className={`px-2.5 py-1 text-[10px] font-mono font-semibold tracking-wide transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-cyber-red/70 ${
                active
                  ? 'bg-cyber-red/15 text-cyber-red border border-cyber-red/50'
                  : 'text-gray-400 border border-transparent hover:text-gray-200 hover:bg-white/5'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default UiModeToggle;
