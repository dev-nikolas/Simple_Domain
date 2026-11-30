/**
 * Simple Domain — Configuración declarativa de rutas (Modo Exclusivo Administrador).
 */

export type UserRole = 'admin' | 'analyst' | 'user';

export interface RouteConfigEntry {
  path: string;
  label: string;
  matchPrefix?: boolean;
}

export const ADMIN_DEFAULT_ROUTE = '/admin';

export const ROUTE_CONFIG: RouteConfigEntry[] = [
  { path: '/admin', label: 'Panel Admin' },
  { path: '/admin/users', label: 'Gestión de Usuarios' },
  { path: '/admin/chat', label: 'Terminal de Chat' },
  { path: '/admin/c/', label: 'Conversación Activa', matchPrefix: true },
  { path: '/admin/models', label: 'Modelos RELIC' },
  { path: '/admin/abilities', label: 'Habilidades y MCP' },
  { path: '/admin/memory', label: 'Memoria Episódica' },
  { path: '/admin/analytics', label: 'Analítica y Telemetría' },
  { path: '/admin/versions', label: 'Versiones RELIC-OS' },
];

export function normalizeRole(_role?: string): UserRole {
  return 'admin';
}

export function getDefaultRouteForRole(_role?: string): string {
  return ADMIN_DEFAULT_ROUTE;
}

export function isRouteAllowedForRole(route: string, _role?: string): boolean {
  return ROUTE_CONFIG.some((item) =>
    item.matchPrefix ? route.startsWith(item.path) : route === item.path
  );
}
