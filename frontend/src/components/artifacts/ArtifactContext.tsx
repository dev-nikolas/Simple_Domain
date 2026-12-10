import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ChatArtifact } from './artifactTypes';

interface ArtifactContextValue {
  artifacts: ChatArtifact[];
  activeArtifact: ChatArtifact | null;
  activeArtifactId: string | null;
  isOpen: boolean;
  registerArtifact: (artifact: ChatArtifact) => void;
  openArtifact: (artifact: ChatArtifact) => void;
  selectArtifact: (id: string) => void;
  closePanel: () => void;
  clearArtifacts: () => void;
}

const ArtifactContext = createContext<ArtifactContextValue | null>(null);

const ArtifactSourceContext = createContext<string>('');

export const ArtifactSourceProvider = ArtifactSourceContext.Provider;

export function useArtifactSource(): string {
  return useContext(ArtifactSourceContext);
}

export const ArtifactProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [artifacts, setArtifacts] = useState<ChatArtifact[]>([]);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const registerArtifact = useCallback((artifact: ChatArtifact) => {
    setArtifacts((prev) => {
      const idx = prev.findIndex((a) => a.id === artifact.id);
      if (idx >= 0) {
        if (prev[idx].code === artifact.code && prev[idx].filename === artifact.filename) return prev;
        const next = [...prev];
        next[idx] = artifact;
        return next;
      }
      return [...prev, artifact];
    });
  }, []);

  const openArtifact = useCallback((artifact: ChatArtifact) => {
    registerArtifact(artifact);
    setActiveArtifactId(artifact.id);
    setIsOpen(true);
  }, [registerArtifact]);

  const selectArtifact = useCallback((id: string) => {
    setActiveArtifactId(id);
    setIsOpen(true);
  }, []);

  const closePanel = useCallback(() => setIsOpen(false), []);

  const clearArtifacts = useCallback(() => {
    setArtifacts([]);
    setActiveArtifactId(null);
    setIsOpen(false);
  }, []);

  const activeArtifact = useMemo(
    () => (activeArtifactId ? artifacts.find((a) => a.id === activeArtifactId) ?? null : null),
    [artifacts, activeArtifactId],
  );

  const value = useMemo<ArtifactContextValue>(() => ({
    artifacts,
    activeArtifact,
    activeArtifactId: activeArtifact?.id || null,
    isOpen,
    registerArtifact,
    openArtifact,
    selectArtifact,
    closePanel,
    clearArtifacts,
  }), [artifacts, activeArtifact, isOpen, registerArtifact, openArtifact, selectArtifact, closePanel, clearArtifacts]);

  return <ArtifactContext.Provider value={value}>{children}</ArtifactContext.Provider>;
};

export function useArtifacts(): ArtifactContextValue | null {
  return useContext(ArtifactContext);
}
