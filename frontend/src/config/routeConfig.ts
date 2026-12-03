/**
 * Simple Domain — Configuración declarativa de rutas por Rol (admin vs user).
 */

export type UserRole = 'admin' | 'analyst' | 'user';

export interface RouteConfigEntry {
  path: string;
  label: string;
  matchPrefix?: boolean;
}

export const ADMIN_DEFAULT_ROUTE = '/admin';
export const USER_DEFAULT_ROUTE = '/user/chat';

export const ADMIN_ROUTE_CONFIG: RouteConfigEntry[] = [
  { path: '/admin', label: 'Panel Admin' },
  { path: '/admin/users', label: 'Gestión de Usuarios' },
  { path: '/admin/servers', label: 'Servidores & Salud' },
  { path: '/admin/chat', label: 'Chat' },
  { path: '/admin/c/', label: 'Conversación Activa', matchPrefix: true },
  { path: '/admin/models', label: 'Modelos de IA' },
  { path: '/admin/abilities', label: 'Habilidades y MCP' },
  { path: '/admin/memory', label: 'Memoria' },
  { path: '/admin/analytics', label: 'Analítica y Telemetría' },
  { path: '/admin/versions', label: 'Versiones' },
  { path: '/plans', label: 'Planes' },
];

export const USER_ROUTE_CONFIG: RouteConfigEntry[] = [
  { path: '/user/chat', label: 'Chat' },
  { path: '/user/c/', label: 'Conversación Activa', matchPrefix: true },
  { path: '/user/models', label: 'Modelos de IA' },
  { path: '/user/abilities', label: 'Habilidades' },
  { path: '/user/memory', label: 'Memoria' },
  { path: '/user/analytics', label: 'Telemetría / Analítica' },
  { path: '/user/config', label: 'Configuración' },
  { path: '/user/profile', label: 'Mi Perfil' },
];

export const ROUTE_CONFIG = ADMIN_ROUTE_CONFIG;

export function normalizeRole(role?: string): UserRole {
  const clean = String(role || 'user').trim().toLowerCase();
  if (clean === 'admin') return 'admin';
  if (clean === 'analyst') return 'analyst';
  return 'user';
}

export function getDefaultRouteForRole(role?: string): string {
  return normalizeRole(role) === 'admin' ? ADMIN_DEFAULT_ROUTE : USER_DEFAULT_ROUTE;
}

export function isRouteAllowedForRole(route: string, role?: string): boolean {
  const list = normalizeRole(role) === 'admin' ? ADMIN_ROUTE_CONFIG : USER_ROUTE_CONFIG;
  return list.some((item) => (item.matchPrefix ? route.startsWith(item.path) : route === item.path));
}
