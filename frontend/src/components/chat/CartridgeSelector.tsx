/**
 * Simple Domain — Selector de Cartuchos Cognitivos RELIC
 * Principio de Responsabilidad Única (SRP): Selección de cartucho de dominio activo.
 */

import React, { useState, useEffect } from 'react';
import { ChevronDown, Check, Layers } from 'lucide-react';

export interface CartridgeInfo {
  id: string;
  name: string;
  domain: string;
  loraActive: boolean;
  kbDocs: number;
  description: string;
}

export const AVAILABLE_CARTRIDGES: CartridgeInfo[] = [
  {
    id: 'none',
    name: 'Ninguno · Opcional',
    domain: 'Opcional',
    loraActive: false,
    kbDocs: 0,
    description: 'Sin cartucho específico; usar el modelo base directamente.',
  },
  {
    id: 'auto',
    name: 'Auto · Router',
    domain: 'Dinámico',
    loraActive: true,
    kbDocs: 154,
    description: 'Enrutamiento dinámico automático según la consulta.',
  },
  {
    id: 'sistemas',
    name: 'Sistemas · Kernel',
    domain: 'C / POSIX / Kernel',
    loraActive: true,
    kbDocs: 82,
    description: 'Optimización de bajo nivel, memoria y arquitectura.',
  },
  {
    id: 'ciberseguridad',
    name: 'Ciber · Reversing',
    domain: 'Seguridad / Exploits',
    loraActive: true,
    kbDocs: 48,
    description: 'Desofuscación, análisis de payloads y mitigaciones.',
  },
  {
    id: 'gis_datos',
    name: 'GIS · Datos',
    domain: 'Topología & Grafos',
    loraActive: true,
    kbDocs: 24,
    description: 'Cálculo espacial, grafos y análisis relacional.',
  },
];

interface CartridgeSelectorProps {
  activeCartridgeId?: string;
  onSelectCartridge?: (id: string) => void;
  dropUp?: boolean;
  variant?: 'navbar' | 'input';
}

export const CartridgeSelector: React.FC<CartridgeSelectorProps> = ({
  activeCartridgeId = 'none',
  onSelectCartridge,
  dropUp = false,
  variant = 'input',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const current = AVAILABLE_CARTRIDGES.find((c) => c.id === activeCartridgeId) || AVAILABLE_CARTRIDGES[0];
  const isNavbar = variant === 'navbar';

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <div className="relative font-sans select-none min-w-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={
          isNavbar
            ? 'flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] bg-white/5 hover:bg-white/10 rounded-full text-xs text-gray-200 hover:text-white transition-colors cursor-pointer border border-white/10 hover:border-white/20'
            : 'flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] bg-[#14161c] hover:bg-[#1a1d24] border border-white/10 hover:border-white/20 text-gray-200 hover:text-white rounded-full text-xs transition-colors cursor-pointer'
        }
        title="Seleccionar Cartucho de Dominio RELIC"
      >
        <Layers className="w-3.5 h-3.5 text-[#e06c7a] shrink-0" />
        <span className="font-medium text-xs text-gray-100 truncate">{current.name.split(' · ')[0]}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform shrink-0 ${isOpen ? 'rotate-180 text-white' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-[90]" onClick={() => setIsOpen(false)} />
          <div
            role="listbox"
            aria-label="Cartuchos de dominio"
            className={`absolute ${isNavbar ? 'left-0' : 'right-0'} w-64 sm:w-72 max-w-[calc(100vw-1.5rem)] bg-[#14161c] border border-white/10 rounded-2xl p-2 z-[100] shadow-2xl shadow-black/80 ${
              dropUp ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
          >
            <div className="px-3 py-2 border-b border-white/10 text-xs text-gray-300 font-semibold mb-1.5 flex items-center justify-between">
              <span>Cartucho (opcional)</span>
              <span className="px-2 py-0.5 rounded-full bg-[#9e2a3b]/15 text-[#f08c98] text-[10px] font-medium">
                LoRA + KB
              </span>
            </div>

            <div className="space-y-1 max-h-64 overflow-y-auto">
              {AVAILABLE_CARTRIDGES.map((cartridge) => {
                const isSelected = cartridge.id === activeCartridgeId;
                return (
                  <button
                    key={cartridge.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectCartridge?.(cartridge.id);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 min-h-[44px] rounded-xl transition-colors cursor-pointer border ${
                      isSelected
                        ? 'bg-[#9e2a3b]/15 border-[#b83244]/50 text-white'
                        : 'bg-transparent border-transparent hover:bg-[#1a1d24] hover:border-white/10 text-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium">
                      <span className={isSelected ? 'text-white' : 'text-gray-200'}>
                        {cartridge.name}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#e06c7a] shrink-0" />}
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-1">
                      {cartridge.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default CartridgeSelector;
