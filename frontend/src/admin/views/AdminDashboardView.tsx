/**
 * Simple Domain — Panel Exclusivo de Administración (AdminDashboardView /admin)
 * Estado del sistema y accesos directos a módulos administrativos sin planes de pago.
 */

import React from 'react';
import { Activity, BarChart3, BookOpen, Cpu, Plug, Server, ShieldCheck, Users } from 'lucide-react';
import { ControlPlaneUser } from '../../services/controlPlaneService';

interface AdminDashboardViewProps {
  currentUser: ControlPlaneUser;
  engineOnline: boolean;
  isGatewayOffline: boolean;
  installedModelsCount: number;
  activeModelName: string | null;
  onNavigate: (route: string) => void;
}

const ADMIN_MODULES = [
  {
    route: '/admin/users',
    title: 'Gestión de Usuarios',
    description: 'Administrar cuentas, roles, estados de activación y permisos del sistema.',
    icon: Users,
    badge: 'USUARIOS',
  },
  {
    route: '/admin/audit',
    title: 'Visor de Auditoría',
    description: 'Consultar, filtrar y exportar eventos de auditoría en JSON o CSV.',
    icon: BarChart3,
    badge: 'AUDITORÍA',
  },
  {
    route: '/admin/analytics',
    title: 'Analítica y Telemetría',
    description: 'Métricas de consumo de tokens, latencia, sesiones y rendimiento global.',
    icon: BarChart3,
    badge: 'MÉTRICAS',
  },
  {
    route: '/admin/models',
    title: 'Hub de Modelos',
    description: 'Gestionar modelos locales, descargas, conversiones y motor de inferencia.',
    icon: Cpu,
    badge: 'MOTOR IA',
  },
  {
    route: '/admin/connectors',
    title: 'Conectores',
    description: 'Gestionar conectores MCP, documentos, red, web y herramientas activas.',
    icon: Plug,
    badge: 'CONECTORES',
  },
  {
    route: '/admin/skills',
    title: 'Skills',
    description: 'Configurar skills por defecto, instrucciones personalizadas y modelos permitidos.',
    icon: BookOpen,
    badge: 'SKILLS',
  },
  {
    route: '/admin/servers',
    title: 'Servidores & Salud',
    description: 'Monitoreo en vivo de PostgreSQL, Redis, Gateway, Engine y nodos conectados.',
    icon: Server,
    badge: 'INFRAESTRUCTURA',
  },
];

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentUser,
  engineOnline,
  isGatewayOffline,
  installedModelsCount,
  activeModelName,
  onNavigate,
}) => (
  <div className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-6 font-sans">
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="rounded-2xl bg-surface border border-white/10 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-all duration-200">
        <div>
          <div className="flex items-center gap-2 text-relic-muted text-xs font-medium uppercase tracking-wider mb-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>Panel de Control Administrativo</span>
          </div>
          <h1 className="text-xl font-semibold text-white tracking-tight">
            Centro de Operaciones — {currentUser.name || 'Administrador'}
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Supervisión del sistema, usuarios, modelos e infraestructura RELIC.
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-medium border ${
            !isGatewayOffline
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              : 'bg-relic-danger-subtle text-danger-soft border-relic-danger/40'
          }`}
        >
          {isGatewayOffline ? 'Gateway Offline' : 'Gateway Online'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-surface border border-white/10 p-5 transition-all duration-200 hover:border-white/20 hover:bg-surface-raised">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
            <span className="font-medium">Motor de Inferencia</span>
            <Activity className="w-4 h-4 text-relic-muted" />
          </div>
          <div className="text-lg font-semibold font-mono text-white">{engineOnline ? 'ACTIVO' : 'INACTIVO'}</div>
          <div className="text-xs text-gray-400 mt-1 truncate">
            Modelo: <span className="font-mono text-gray-300">{activeModelName || 'Ninguno seleccionado'}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface border border-white/10 p-5 transition-all duration-200 hover:border-white/20 hover:bg-surface-raised">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
            <span className="font-medium">Modelos Instalados</span>
            <Cpu className="w-4 h-4 text-relic-muted" />
          </div>
          <div className="text-lg font-semibold font-mono text-white">{installedModelsCount}</div>
          <div className="text-xs text-gray-400 mt-1">Disponibles en almacenamiento local</div>
        </div>

        <div className="rounded-2xl bg-surface border border-white/10 p-5 transition-all duration-200 hover:border-white/20 hover:bg-surface-raised">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
            <span className="font-medium">Sesión Administrativa</span>
            <ShieldCheck className="w-4 h-4 text-relic-muted" />
          </div>
          <div className="text-lg font-semibold text-white uppercase">{currentUser.role}</div>
          <div className="text-xs text-gray-400 mt-1 truncate font-mono">{currentUser.email}</div>
        </div>
      </div>

      <div>
        <h2 className="text-xs font-medium uppercase tracking-wider text-gray-400 mb-3">
          Módulos del Sistema
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ADMIN_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.route}
                type="button"
                onClick={() => onNavigate(mod.route)}
                className="text-left rounded-2xl bg-surface hover:bg-surface-raised border border-white/10 hover:border-white/20 p-5 transition-all duration-200 cursor-pointer group flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-9 h-9 rounded-xl bg-relic-surface-2 border border-relic-border flex items-center justify-center">
                      <Icon className="w-4 h-4 text-relic-muted group-hover:scale-105 transition-transform" />
                    </div>
                    <span className="text-xs font-medium uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-400">
                      {mod.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-white group-hover:text-danger-soft transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">{mod.description}</p>
                </div>
                <div className="text-xs text-relic-muted font-medium">
                  Abrir módulo →
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  </div>
);
