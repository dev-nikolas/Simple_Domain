/**
 * Simple Domain — Hook de Enrutamiento SPA (Namespace Exclusivo Administrador /admin/*)
 */

import { useCallback, useEffect, useState } from 'react';

export type AppRoute = string;

export function useRouter() {
  const getNormalizedPath = (): string => {
    const p = window.location.pathname;
    const params = new URLSearchParams(window.location.search);
    if (params.get('c')) return `/admin/c/${params.get('c')}`;
    if (p.startsWith('/admin/c/')) return p;
    if (p.startsWith('/c/')) return `/admin/c/${p.replace('/c/', '')}`;

    if (p === '/login') return '/login';
    if (p === '/register') return '/register';

    if (p.startsWith('/admin/users')) return '/admin/users';
    if (p.startsWith('/admin/chat') || p === '/chat' || p === '/new') return '/admin/chat';
    if (p.startsWith('/admin/models') || p.startsWith('/models')) return '/admin/models';
    if (p.startsWith('/admin/abilities') || p.startsWith('/abilities')) return '/admin/abilities';
    if (p.startsWith('/admin/memory') || p.startsWith('/memory')) return '/admin/memory';
    if (p.startsWith('/admin/analytics') || p.startsWith('/analytics')) return '/admin/analytics';
    if (p.startsWith('/admin/versions') || p.startsWith('/versions') || p.startsWith('/plans')) {
      return '/admin/versions';
    }
    if (p === '/admin' || p === '/admin/') return '/admin';
    if (p === '/home' || p === '/' || p === '') return '/home';
    return '/admin';
  };

  const extractConversationId = (route: string): string | null => {
    if (route.startsWith('/admin/c/')) {
      return route.replace('/admin/c/', '').trim() || null;
    }
    if (route.startsWith('/c/')) {
      return route.replace('/c/', '').trim() || null;
    }
    return null;
  };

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
