/**
 * Simple Domain — Hook de Enrutamiento SPA (Namespaces /admin/* y /user/*)
 */

import { useCallback, useEffect, useState } from 'react';
import { extractConversationIdFromRoute, normalizeAppPath } from '../utils/routerPaths';

export type AppRoute = string;

export function useRouter() {
  const getNormalizedPath = (): string => normalizeAppPath(window.location.pathname, window.location.search);

  const extractConversationId = (route: string): string | null => extractConversationIdFromRoute(route);

  const [currentRoute, setCurrentRoute] = useState<string>(getNormalizedPath);
  const [conversationId, setConversationId] = useState<string | null>(() =>
    extractConversationId(getNormalizedPath())
  );

  useEffect(() => {
    const normalized = getNormalizedPath();
    if (window.location.pathname !== normalized) {
      try {
        window.history.replaceState({}, '', normalized);
      } catch {
        // Ignorar
      }
    }
    const onPopState = () => {
      const path = getNormalizedPath();
      setCurrentRoute(path);
      setConversationId(extractConversationId(path));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((route: string, replace = false) => {
    try {
      if (window.location.pathname !== route) {
        if (replace) {
          window.history.replaceState({}, '', route);
        } else {
          window.history.pushState({}, '', route);
        }
      }
      setCurrentRoute(route);
      setConversationId(extractConversationId(route));
    } catch {
      // Evitar cuelgues si el navegador limita pushState
    }
  }, []);

  return { currentRoute, conversationId, navigate };
}
