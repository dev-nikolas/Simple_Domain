/**
 * Pure routing helpers (testable, no React/window side effects).
 */

export type SessionRole = 'admin' | 'user' | null | undefined;

export function resolveConversationRouteForRole(conversationId: string, role: 'admin' | 'user'): string {
  return role === 'admin' ? `/admin/c/${conversationId}` : `/user/c/${conversationId}`;
}

export function extractConversationIdFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const c = params.get('c');
  const trimmed = c?.trim();
  return trimmed ? trimmed : null;
}

export function normalizeAppPath(pathname: string, search: string = '', role?: SessionRole): string {
  const p = pathname;
  const pendingC = extractConversationIdFromSearch(search);
  if (pendingC) {
    if (role === 'user') return resolveConversationRouteForRole(pendingC, 'user');
    if (role === 'admin') return resolveConversationRouteForRole(pendingC, 'admin');
    // Sin sesión/rol: no enrutar a admin; el caller debe conservar el id y enviar a login/home.
    return '/home';
  }

  if (p === '/login') return '/login';
  if (p === '/register') return '/register';
  if (p === '/setup') return '/setup';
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
  if (p.startsWith('/admin/audit')) return '/admin/audit';
  if (p.startsWith('/admin/servers')) return '/admin/servers';
  if (p.startsWith('/admin/chat') || p === '/chat' || p === '/new') return '/admin/chat';
  if (p.startsWith('/admin/models/catalog')) return '/admin/models/catalog';
  if (p.startsWith('/admin/models/explorer')) return '/admin/models/explorer';
  if (p.startsWith('/admin/models/cartridges')) return '/admin/models/cartridges';
  if (p.startsWith('/admin/models/infrastructure') || p.startsWith('/admin/config')) return '/admin/config';
  if (p.startsWith('/admin/models') || p.startsWith('/models')) return '/admin/models';
  if (p.startsWith('/admin/connectors') || p.startsWith('/admin/abilities') || p.startsWith('/abilities')) {
    return '/admin/connectors';
  }
  if (p.startsWith('/admin/skills') || p.startsWith('/admin/memory') || p.startsWith('/memory')) {
    return '/admin/skills';
  }
  if (p.startsWith('/admin/analytics') || p.startsWith('/analytics')) return '/admin/analytics';
  if (p === '/admin' || p === '/admin/') return '/admin/users';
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
