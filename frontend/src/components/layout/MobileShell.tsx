import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

interface MobileLayoutContextValue {
  isMobile: boolean;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
}

const MobileLayoutContext = createContext<MobileLayoutContextValue | null>(null);

export function useMobileLayout(): MobileLayoutContextValue {
  const ctx = useContext(MobileLayoutContext);
  if (!ctx) {
    return {
      isMobile: false,
      isDrawerOpen: false,
      openDrawer: () => undefined,
      closeDrawer: () => undefined,
      toggleDrawer: () => undefined,
    };
  }
  return ctx;
}

export function useMobileLayoutOptional(): MobileLayoutContextValue | null {
  return useContext(MobileLayoutContext);
}

interface MobileShellProps {
  children: React.ReactNode;
  isMobile?: boolean;
}

/**
 * Responsive shell (tipo estable): evita desmontar el árbol de chat al cruzar 768px.
 * Mantiene el mismo componente/wrapper y solo cambia layout/comportamiento interno.
 */
export const MobileShell: React.FC<MobileShellProps> = ({ children, isMobile = true }) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const openDrawer = useCallback(() => { if (isMobile) setIsDrawerOpen(true); }, [isMobile]);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const toggleDrawer = useCallback(() => { if (isMobile) setIsDrawerOpen((v) => !v); }, [isMobile]);

  // Al pasar a desktop, cerrar drawer móvil (sin desmontar children).
  useEffect(() => {
    if (!isMobile) setIsDrawerOpen(false);
  }, [isMobile]);

  const value = useMemo<MobileLayoutContextValue>(
    () => ({ isMobile, isDrawerOpen: isMobile ? isDrawerOpen : false, openDrawer, closeDrawer, toggleDrawer }),
    [isMobile, isDrawerOpen, openDrawer, closeDrawer, toggleDrawer],
  );

  return (
    <MobileLayoutContext.Provider value={value}>
      <div
        data-shell={isMobile ? 'mobile' : 'desktop'}
        className={isMobile ? 'min-h-[100dvh] w-full max-w-full overflow-x-hidden' : 'min-h-[100dvh] w-full'}
      >
        {isMobile && (
          <style>{`
            [data-shell="mobile"] aside[class*="w-14"],
            [data-shell="mobile"] aside[class*="w-16"] { display: none !important; }
          `}</style>
        )}
        {children}
      </div>
    </MobileLayoutContext.Provider>
  );
};

export default MobileShell;
