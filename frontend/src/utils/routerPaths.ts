/**
 * Pure routing helpers (testable, no React/window side effects).
 */

function conversationRouteForPath(pathname: string, conversationId: string): string {
  return pathname.startsWith('/user') ? `/user/c/${conversationId}` : `/admin/c/${conversationId}`;
}

export function normalizeAppPath(pathname: string, search: string = ''): string {
  const p = pathname;
  const params = new URLSearchParams(search);
  const c = params.get('c');
  if (c) return conversationRouteForPath(p, c);

  if (p === '/login') return '/login';
  if (p === '/register') return '/register';
  if (p === '/home' || p === '/' || p === '') return '/home';

  // Namespace /user/*
  if (p.startsWith('/user/c/')) return p;
  if (p.startsWith('/user/chat') || p === '/user' || p === '/user/') return '/user/chat';
  if (p.startsWith('/user/models')) return '/user/models';
  if (p.startsWith('/user/connectors') || p.startsWith('/user/abilities')) return '/user/connectors';
  if (p.startsWith('/user/skills') || p.startsWith('/user/memory')) return '/user/skills';
  if (p.startsWith('/user/analytics')) return '/user/analytics';
  if (p.startsWith('/user/config')) return '/user/config';
  if (p.startsWith('/user/profile')) return '/user/profile';

  // Namespace /admin/*
  if (p.startsWith('/admin/c/')) return p;
  if (p.startsWith('/c/')) return `/admin/c/${p.replace('/c/', '')}`;
  if (p.startsWith('/admin/users')) return '/admin/users';
  if (p.startsWith('/admin/servers')) return '/admin/servers';
  if (p.startsWith('/admin/chat') || p === '/chat' || p === '/new') return '/admin/chat';
  if (p.startsWith('/admin/models') || p.startsWith('/models')) return '/admin/models';
  if (p.startsWith('/admin/connectors') || p.startsWith('/admin/abilities') || p.startsWith('/abilities')) {
    return '/admin/connectors';
  }
  if (p.startsWith('/admin/skills') || p.startsWith('/admin/memory') || p.startsWith('/memory')) {
    return '/admin/skills';
  }
  if (p.startsWith('/admin/analytics') || p.startsWith('/analytics')) return '/admin/analytics';
  if (p.startsWith('/admin/versions') || p.startsWith('/versions') || p.startsWith('/plans')) {
    return '/admin/versions';
  }
  if (p === '/admin' || p === '/admin/') return '/admin';
  return '/home';
}

export function extractConversationIdFromRoute(route: string): string | null {
  if (route.startsWith('/user/c/')) {
    return route.replace('/user/c/', '').trim() || null;
  }
  if (route.startsWith('/admin/c/')) {
    return route.replace('/admin/c/', '').trim() || null;
  }
  if (route.startsWith('/c/')) {
    return route.replace('/c/', '').trim() || null;
  }
  return null;
}
