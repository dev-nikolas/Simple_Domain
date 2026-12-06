import React, { createContext, useContext, useMemo } from 'react';

interface DesktopLayoutContextValue {
  isMobile: boolean;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
}

const DesktopLayoutContext = createContext<DesktopLayoutContextValue | null>(null);

export function useDesktopLayoutOptional(): DesktopLayoutContextValue | null {
  return useContext(DesktopLayoutContext);
}

interface DesktopShellProps {
  children: React.ReactNode;
}

/**
 * DesktopShell (>=768px): wrapper estable de escritorio. No monta drawer móvil.
 * Envuelve el mismo children que MobileShell para que el árbol de vistas no se duplique.
 */
export const DesktopShell: React.FC<DesktopShellProps> = ({ children }) => {
  const value = useMemo<DesktopLayoutContextValue>(
    () => ({
      isMobile: false,
      isDrawerOpen: false,
      openDrawer: () => undefined,
      closeDrawer: () => undefined,
      toggleDrawer: () => undefined,
    }),
    [],
  );

  return (
    <DesktopLayoutContext.Provider value={value}>
      <div data-shell="desktop" className="min-h-screen w-full">
        {children}
      </div>
    </DesktopLayoutContext.Provider>
  );
};

export default DesktopShell;
