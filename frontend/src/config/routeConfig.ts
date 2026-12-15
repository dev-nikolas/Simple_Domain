/**
 * Simple Domain — Configuración declarativa de rutas por Rol (admin vs user).
 */

export type UserRole = 'admin' | 'operator' | 'analyst' | 'user';

export interface RouteConfigEntry {
  path: string;
  label: string;
  matchPrefix?: boolean;
}

export const ADMIN_DEFAULT_ROUTE = '/admin/users';
export const USER_DEFAULT_ROUTE = '/user/chat';

export const ADMIN_ROUTE_CONFIG: RouteConfigEntry[] = [
  { path: '/admin/users', label: 'Gestión de Usuarios' },
  { path: '/admin/audit', label: 'Auditoría (audit_logs)' },
  { path: '/admin/servers', label: 'Servidores & Salud' },
  { path: '/admin/chat', label: 'Chat' },
  { path: '/admin/c/', label: 'Conversación Activa', matchPrefix: true },
  { path: '/admin/models', label: 'Modelos de IA' },
  { path: '/admin/models/catalog', label: 'Añadir Modelo' },
  { path: '/admin/models/explorer', label: 'Importar Modelos' },
  { path: '/admin/models/cartridges', label: 'Cartuchos' },
  { path: '/admin/config', label: 'Configuración' },
  { path: '/admin/connectors', label: 'Conectores' },
  { path: '/admin/skills', label: 'Skills' },
  { path: '/admin/analytics', label: 'Analítica y Telemetría' },
];

export const USER_ROUTE_CONFIG: RouteConfigEntry[] = [
  { path: '/user/chat', label: 'Chat' },
  { path: '/user/c/', label: 'Conversación Activa', matchPrefix: true },
  { path: '/user/models', label: 'Modelos de IA' },
  { path: '/user/connectors', label: 'Conectores' },
  { path: '/user/skills', label: 'Skills' },
  { path: '/user/analytics', label: 'Telemetría / Analítica' },
  { path: '/user/config', label: 'Configuración' },
  { path: '/user/profile', label: 'Mi Perfil' },
];

export const ROUTE_CONFIG = ADMIN_ROUTE_CONFIG;

export function normalizeRole(role?: string): UserRole {
  const clean = String(role || 'user').trim().toLowerCase();
  if (clean === 'admin') return 'admin';
  if (clean === 'operator') return 'operator';
  if (clean === 'analyst') return 'analyst';
  return 'user';
}

const USER_TO_ADMIN_ROUTE: Record<string, string> = {
  '/user/models': '/admin/models',
  '/user/config': '/admin/config',
  '/user/chat': '/admin/chat',
  '/user/connectors': '/admin/connectors',
  '/user/skills': '/admin/skills',
  '/user/analytics': '/admin/analytics',
  '/user/profile': '/admin/users',
};

export function mapEquivalentRouteForRole(route: string, role?: string): string {
  const normalized = normalizeRole(role);
  if (normalized === 'admin') {
    if (route.startsWith('/user/c/')) return `/admin/c/${route.slice('/user/c/'.length)}`;
    if (USER_TO_ADMIN_ROUTE[route]) return USER_TO_ADMIN_ROUTE[route];
  }
  return getDefaultRouteForRole(normalized);
}

export function getDefaultRouteForRole(role?: string): string {
  return normalizeRole(role) === 'admin' ? ADMIN_DEFAULT_ROUTE : USER_DEFAULT_ROUTE;
}

export function isRouteAllowedForRole(route: string, role?: string): boolean {
  const list = normalizeRole(role) === 'admin' ? ADMIN_ROUTE_CONFIG : USER_ROUTE_CONFIG;
  return list.some((item) => (item.matchPrefix ? route.startsWith(item.path) : route === item.path));
}
