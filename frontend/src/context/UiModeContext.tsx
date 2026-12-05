import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type UiMode = 'simple' | 'advanced';

export const UI_MODE_STORAGE_KEY = 'relic_ui_mode';
export const UI_MODE_EVENT = 'relic:ui-mode-change';
const DEFAULT_UI_MODE: UiMode = 'advanced';

function isUiMode(value: unknown): value is UiMode {
  return value === 'simple' || value === 'advanced';
}

export function readStoredUiMode(): UiMode {
  if (typeof window === 'undefined') return DEFAULT_UI_MODE;
  try {
    const raw = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
    return isUiMode(raw) ? raw : DEFAULT_UI_MODE;
  } catch {
    return DEFAULT_UI_MODE;
  }
}

function writeStoredUiMode(mode: UiMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignorar errores de storage (modo privado / cuota) y mantener estado en memoria.
  }
  try {
    window.dispatchEvent(new CustomEvent<UiMode>(UI_MODE_EVENT, { detail: mode }));
  } catch {
    // noop
  }
}

export interface UiModeContextValue {
  mode: UiMode;
  isSimple: boolean;
  isAdvanced: boolean;
  setMode: (mode: UiMode) => void;
  toggleMode: () => void;
}

const UiModeContext = createContext<UiModeContextValue | null>(null);

export const UiModeProvider: React.FC<{ children: React.ReactNode; defaultMode?: UiMode }> = ({
  children,
  defaultMode,
}) => {
  const [mode, setModeState] = useState<UiMode>(() => defaultMode ?? readStoredUiMode());

  const setMode = useCallback((next: UiMode) => {
    setModeState(next);
    writeStoredUiMode(next);
  }, []);

  const toggleMode = useCallback(() => {
    setModeState((prev) => {
      const next: UiMode = prev === 'simple' ? 'advanced' : 'simple';
      writeStoredUiMode(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== UI_MODE_STORAGE_KEY) return;
      setModeState(isUiMode(e.newValue) ? e.newValue : DEFAULT_UI_MODE);
    };
    const onLocal = (e: Event) => {
      const detail = (e as CustomEvent<unknown>).detail;
      if (isUiMode(detail)) setModeState(detail);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(UI_MODE_EVENT, onLocal as EventListener);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(UI_MODE_EVENT, onLocal as EventListener);
    };
  }, []);

  const value = useMemo<UiModeContextValue>(
    () => ({
      mode,
      isSimple: mode === 'simple',
      isAdvanced: mode === 'advanced',
      setMode,
      toggleMode,
    }),
    [mode, setMode, toggleMode]
  );

  return <UiModeContext.Provider value={value}>{children}</UiModeContext.Provider>;
};

/**
 * Hook seguro: funciona con o sin UiModeProvider.
 * Sin provider usa localStorage (clave `relic_ui_mode`) + evento local y por defecto "simple".
 */
export function useUiMode(): UiModeContextValue {
  const ctx = useContext(UiModeContext);
  const [localMode, setLocalMode] = useState<UiMode>(() => readStoredUiMode());

  useEffect(() => {
    if (ctx) return;
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== UI_MODE_STORAGE_KEY) return;
      setLocalMode(isUiMode(e.newValue) ? e.newValue : DEFAULT_UI_MODE);
    };
    const onLocal = (e: Event) => {
      const detail = (e as CustomEvent<unknown>).detail;
      if (isUiMode(detail)) setLocalMode(detail);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(UI_MODE_EVENT, onLocal as EventListener);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(UI_MODE_EVENT, onLocal as EventListener);
    };
  }, [ctx]);

  const setLocal = useCallback((next: UiMode) => {
    setLocalMode(next);
    writeStoredUiMode(next);
  }, []);

  const toggleLocal = useCallback(() => {
    setLocalMode((prev) => {
      const next: UiMode = prev === 'simple' ? 'advanced' : 'simple';
      writeStoredUiMode(next);
      return next;
    });
  }, []);

  if (ctx) return ctx;

  return {
    mode: localMode,
    isSimple: localMode === 'simple',
    isAdvanced: localMode === 'advanced',
    setMode: setLocal,
    toggleMode: toggleLocal,
  };
}
