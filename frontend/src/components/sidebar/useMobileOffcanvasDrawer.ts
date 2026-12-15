import { useCallback, useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  );
}

export function useMobileOffcanvasDrawer(open: boolean, onClose: () => void, routeKey?: string | null) {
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
    if (!open) { routeKeyRef.current = routeKey; return; }
    if (routeKeyRef.current !== routeKey) { routeKeyRef.current = routeKey; onClose(); }
  }, [routeKey, open, onClose]);

  // Cierre por navegación (popstate/hashchange + pushState/replaceState del router custom).
  useEffect(() => {
    if (!open) return;
    let lastPath = window.location.pathname;
    const handleNav = () => {
      const nextPath = window.location.pathname;
      if (nextPath === lastPath) return;
      lastPath = nextPath;
      onClose();
    };
    const handlePop = () => { lastPath = window.location.pathname; onClose(); };
    window.addEventListener('popstate', handlePop);
    window.addEventListener('hashchange', handlePop);
    const origPush = window.history.pushState.bind(window.history);
    const origReplace = window.history.replaceState.bind(window.history);
    const patchedPush: History['pushState'] = (...args) => { origPush(...args); handleNav(); };
    const patchedReplace: History['replaceState'] = (...args) => { origReplace(...args); handleNav(); };
    window.history.pushState = patchedPush;
    window.history.replaceState = patchedReplace;
    return () => {
      window.removeEventListener('popstate', handlePop);
      window.removeEventListener('hashchange', handlePop);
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
    if (root) { root.setAttribute('aria-hidden', 'true'); (root as HTMLElement & { inert?: boolean }).inert = true; }
    return () => {
      body.style.overflow = prevOverflow;
      if (root) {
        if (prevRootAriaHidden === null) root.removeAttribute('aria-hidden'); else root.setAttribute('aria-hidden', prevRootAriaHidden);
        (root as HTMLElement & { inert?: boolean }).inert = prevRootInert;
      }
    };
  }, [open]);

  // Foco inicial + restauración.
  useEffect(() => {
    if (!open) return;
    lastActiveRef.current = (document.activeElement as HTMLElement) ?? null;
    const id = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getFocusable(panel);
      (focusables[0] || closeBtnRef.current || panel).focus();
    });
    return () => {
      window.cancelAnimationFrame(id);
      const last = lastActiveRef.current;
      if (last && typeof last.focus === 'function' && document.contains(last)) last.focus();
    };
  }, [open]);

  // Cooperación con modales superiores: cerrar o suspender trap.
  useEffect(() => {
    if (!open) return;
    const onModalOpen = () => { modalOpenRef.current = true; onClose(); };
    const onModalClose = () => { modalOpenRef.current = false; };
    window.addEventListener('relic:modal-open', onModalOpen as EventListener);
    window.addEventListener('relic:modal-close', onModalClose as EventListener);
    const observer = new MutationObserver(() => {
      if (document.body.dataset.modalOpen === 'true') { modalOpenRef.current = true; onClose(); }
      else { modalOpenRef.current = false; }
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
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getFocusable(panel);
      if (focusables.length === 0) { e.preventDefault(); (closeBtnRef.current || panel).focus(); return; }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) { if (active === first || !panel.contains(active)) { e.preventDefault(); last.focus(); } }
      else { if (active === last) { e.preventDefault(); first.focus(); } }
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
    if (dx < -56 && dy < 80) onClose();
  };

  return { panelRef, closeBtnRef, onTouchStart, onTouchEnd };
}
