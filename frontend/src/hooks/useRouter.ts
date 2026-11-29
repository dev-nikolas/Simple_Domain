/**
 * Simple Domain — Hook de Enrutamiento Ligero SPA
 * Soporta ruta raíz (/) y rutas de conversación (/c/:id).
 */

import { useCallback, useEffect, useState } from 'react';

export function useRouter() {
  const getNormalizedPath = (): string => {
    const p = window.location.pathname;
    const params = new URLSearchParams(window.location.search);
    if (params.get('c')) return `/c/${params.get('c')}`;
    if (p.startsWith('/c/')) return p;
    if (p === '/login') return '/login';
    if (p === '/register') return '/register';
    if (p === '/chat' || p === '/new') return '/chat';
    if (p.startsWith('/models')) return '/models';
    if (p.startsWith('/abilities')) return '/abilities';
    if (p.startsWith('/memory')) return '/memory';
    if (p.startsWith('/admin/users')) return '/admin/users';
    if (p.startsWith('/analytics')) return '/analytics';
    if (p.startsWith('/plans')) return '/plans';
    if (p === '/home' || p === '/' || p === '') return '/home';
    return '/home';
  };

  const extractConversationId = (route: string): string | null => {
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
    if (window.location.pathname === '/' || window.location.pathname === '') {
      try {
        window.history.replaceState({}, '', '/home');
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
    if (window.location.pathname === route) return;
    try {
      if (replace) {
        window.history.replaceState({}, '', route);
      } else {
        window.history.pushState({}, '', route);
      }
      setCurrentRoute(route);
      setConversationId(extractConversationId(route));
    } catch {
      // Evitar cuelgues si el navegador limita pushState
    }
  }, []);

  return { currentRoute, conversationId, navigate };
}
