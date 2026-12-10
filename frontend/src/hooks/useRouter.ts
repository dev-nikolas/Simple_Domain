/**
 * Simple Domain — Hook de Enrutamiento SPA (Namespaces /admin/* y /user/*)
 */

import { useCallback, useEffect, useState } from 'react';
import { extractConversationIdFromRoute, extractConversationIdFromSearch, normalizeAppPath } from '../utils/routerPaths';

export type AppRoute = string;

const PENDING_CONVERSATION_KEY = 'relic_pending_conversation_id';

function getStoredRole(): 'admin' | 'user' | null {
  try {
    const raw = localStorage.getItem('simple_domain_user');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const role = String(parsed?.role || '').trim().toLowerCase();
    if (role === 'admin') return 'admin';
    if (role === 'user' || role === 'analyst') return 'user';
    return null;
  } catch {
    return null;
  }
}

export function stashPendingConversationFromLocation(): string | null {
  try {
    const id = extractConversationIdFromSearch(window.location.search);
    if (id) {
      sessionStorage.setItem(PENDING_CONVERSATION_KEY, id);
      return id;
    }
    return sessionStorage.getItem(PENDING_CONVERSATION_KEY);
  } catch {
    return null;
  }
}

export function consumePendingConversationId(): string | null {
  try {
    const id = sessionStorage.getItem(PENDING_CONVERSATION_KEY);
    if (id) sessionStorage.removeItem(PENDING_CONVERSATION_KEY);
    return id;
  } catch {
    return null;
  }
}

export function useRouter() {
  const getNormalizedPath = (): string => {
    const role = getStoredRole();
    const pending = extractConversationIdFromSearch(window.location.search);
    if (pending && !role) {
      try { sessionStorage.setItem(PENDING_CONVERSATION_KEY, pending); } catch {}
    }
    return normalizeAppPath(window.location.pathname, window.location.search, role);
  };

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
