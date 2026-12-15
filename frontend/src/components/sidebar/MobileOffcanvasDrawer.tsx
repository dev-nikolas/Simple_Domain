import React from 'react';
import { createPortal } from 'react-dom';
import { useMobileOffcanvasDrawer } from './useMobileOffcanvasDrawer';

export interface MobileOffcanvasDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Cambia cuando la ruta/sesión activa cambia; al cambiar, el drawer se cierra. */
  routeKey?: string | null;
  /** ID de contenido para aria */
  ariaLabel?: string;
  children: React.ReactNode;
}

/**
 * Offcanvas móvil (<768px) en portal a document.body.
 * - z-40 backdrop, z-50 panel
 * - scroll lock + #root inert/aria-hidden al abrir
 * - cierre: backdrop, Escape, cambio de ruta/sesión, swipe izquierda (>56px)
 * - focus trap básico (Tab cíclico)
 * - coopera con modales superiores: cierra/suspende trap en `relic:modal-open` o `data-modal-open` en body
 */
export const MobileOffcanvasDrawer: React.FC<MobileOffcanvasDrawerProps> = ({
  open, onClose, routeKey, ariaLabel = 'Menú de navegación', children,
}) => {
  const { panelRef, closeBtnRef, onTouchStart, onTouchEnd } = useMobileOffcanvasDrawer(open, onClose, routeKey);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-40 sm:hidden" aria-hidden={!open}>
      <div className="absolute inset-0 bg-black/75 backdrop-blur-xs z-40" onClick={onClose} aria-hidden="true" data-testid="mobile-drawer-backdrop" />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        className="absolute top-0 bottom-0 left-0 z-50 w-[84vw] max-w-[320px] h-[100dvh] bg-relic-surface-1 border-r border-relic-border shadow-cyber-panel font-sans flex flex-col outline-none overflow-x-hidden"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Focus sentinel / initial target */}
        <button ref={closeBtnRef} type="button" onClick={onClose} className="sr-only" aria-label="Cerrar menú">
          Cerrar menú
        </button>
        {children}
      </aside>
    </div>,
    document.body,
  );
};

export default MobileOffcanvasDrawer;
