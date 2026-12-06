import React, { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export interface MobileOffcanvasDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Cambia cuando la ruta/sesión activa cambia; al cambiar, el drawer se cierra. */
  routeKey?: string | null;
  /** ID de contenido para aria */
  ariaLabel?: string;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  );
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
  open,
  onClose,
  routeKey,
  ariaLabel = 'Menú de navegación',
  children,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastActiveRef = useRef<HTMLElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const modalOpenRef = useRef<boolean>(false);

  const isModalOpen = useCallback(() => {
    if (typeof document === 'undefined') return false;
    return document.body.dataset.modalOpen === 'true' || modalOpenRef.current;
  }, []);

  // Cierre por cambio de ruta/sesión.
  const routeKeyRef = useRef(routeKey);
  useEffect(() => {
    if (!open) {
      routeKeyRef.current = routeKey;
      return;
    }
    if (routeKeyRef.current !== routeKey) {
      routeKeyRef.current = routeKey;
      onClose();
    }
  }, [routeKey, open, onClose]);

  // Cierre por navegación (popstate/hashchange + pushState/replaceState del router custom).
  useEffect(() => {
    if (!open) return;
    const handleNav = () => onClose();
    window.addEventListener('popstate', handleNav);
    window.addEventListener('hashchange', handleNav);

    const origPush = window.history.pushState.bind(window.history);
    const origReplace = window.history.replaceState.bind(window.history);
    const patchedPush: History['pushState'] = (...args) => { origPush(...args); handleNav(); };
    const patchedReplace: History['replaceState'] = (...args) => { origReplace(...args); handleNav(); };
    window.history.pushState = patchedPush;
    window.history.replaceState = patchedReplace;

    return () => {
      window.removeEventListener('popstate', handleNav);
      window.removeEventListener('hashchange', handleNav);
      // Restaurar solo si seguimos siendo nuestros wrappers.
      if (window.history.pushState === patchedPush) window.history.pushState = origPush;
      if (window.history.replaceState === patchedReplace) window.history.replaceState = origReplace;
    };
  }, [open, onClose]);

  // Scroll lock + inert/aria-hidden en #root.
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    const body = document.body;
    const root = document.getElementById('root');
    const prevOverflow = body.style.overflow;
    const prevRootAriaHidden = root?.getAttribute('aria-hidden') ?? null;
    const prevRootInert = root ? (root as HTMLElement & { inert?: boolean }).inert ?? false : false;

    body.style.overflow = 'hidden';
    if (root) {
      root.setAttribute('aria-hidden', 'true');
      (root as HTMLElement & { inert?: boolean }).inert = true;
    }

    return () => {
      body.style.overflow = prevOverflow;
      if (root) {
        if (prevRootAriaHidden === null) root.removeAttribute('aria-hidden');
        else root.setAttribute('aria-hidden', prevRootAriaHidden);
        (root as HTMLElement & { inert?: boolean }).inert = prevRootInert;
      }
    };
  }, [open]);

  // Foco inicial + restauración.
  useEffect(() => {
    if (!open) return;
    lastActiveRef.current = (document.activeElement as HTMLElement) ?? null;
    // Defer focus to next frame so portal is mounted.
    const id = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getFocusable(panel);
      (focusables[0] || closeBtnRef.current || panel).focus();
    });
    return () => {
      window.cancelAnimationFrame(id);
      const last = lastActiveRef.current;
      if (last && typeof last.focus === 'function') {
        // Restore focus only if the element is still in the document.
        if (document.contains(last)) last.focus();
      }
    };
  }, [open]);

  // Cooperación con modales superiores: cerrar o suspender trap.
  useEffect(() => {
    if (!open) return;
    const onModalOpen = () => {
      modalOpenRef.current = true;
      // Cierre determinista para no competir con z-[60] modales.
      onClose();
    };
    const onModalClose = () => {
      modalOpenRef.current = false;
    };
    window.addEventListener('relic:modal-open', onModalOpen as EventListener);
    window.addEventListener('relic:modal-close', onModalClose as EventListener);

    // También observar data-modal-open en body.
    const observer = new MutationObserver(() => {
      if (document.body.dataset.modalOpen === 'true') {
        modalOpenRef.current = true;
        onClose();
      } else {
        modalOpenRef.current = false;
      }
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-modal-open'] });

    return () => {
      window.removeEventListener('relic:modal-open', onModalOpen as EventListener);
      window.removeEventListener('relic:modal-close', onModalClose as EventListener);
      observer.disconnect();
      modalOpenRef.current = false;
    };
  }, [open, onClose]);

  // Escape + focus trap.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getFocusable(panel);
      if (focusables.length === 0) {
        e.preventDefault();
        (closeBtnRef.current || panel).focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (active === first || !panel.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, isModalOpen]);

  // Swipe izquierda para cerrar.
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartXRef.current = t.clientX;
    touchStartYRef.current = t.clientY;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current == null || touchStartYRef.current == null) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartXRef.current;
    const dy = Math.abs(t.clientY - touchStartYRef.current);
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    // Swipe left threshold > 56px, mostly horizontal.
    if (dx < -56 && dy < 80) {
      onClose();
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-40 sm:hidden" aria-hidden={!open}>
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-xs z-40"
        onClick={onClose}
        aria-hidden="true"
        data-testid="mobile-drawer-backdrop"
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        className="absolute top-0 bottom-0 left-0 z-50 w-[84vw] max-w-[320px] h-[100dvh] bg-[#050508] border-r border-[#232736] shadow-2xl shadow-black/80 font-mono flex flex-col outline-none overflow-x-hidden"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Focus sentinel / initial target */}
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          className="sr-only"
          aria-label="Cerrar menú"
        >
          Cerrar menú
        </button>
        {children}
      </aside>
    </div>,
    document.body,
  );
};

export default MobileOffcanvasDrawer;
