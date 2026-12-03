/**
 * Simple Domain — Panel Exclusivo de Administración (AdminDashboardView /admin)
 * Estado del sistema y accesos directos a módulos administrativos sin planes de pago.
 */

import React from 'react';
import { Activity, BarChart3, BookOpen, Cpu, Package, Plug, Server, ShieldCheck, Users } from 'lucide-react';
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
  {
    route: '/admin/versions',
    title: 'Control de Versiones',
    description: 'Revisar ediciones de RELIC, capacidades de plataforma y despliegues.',
    icon: Package,
    badge: 'VERSIONES',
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
  <div className="flex-1 overflow-y-auto bg-[#050508] text-gray-200 p-6 font-mono">
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="bg-[#0b0d14] border border-[#232736] border-t-2 border-t-cyber-red p-5 cut-corner-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-cyber-red text-xs font-tech uppercase tracking-widest mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>/// PANEL DE CONTROL ADMINISTRATIVO</span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            Centro de Operaciones — {currentUser.name || 'Administrador'}
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            Supervisión del sistema, usuarios, modelos e infraestructura RELIC.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 text-[11px] font-tech uppercase tracking-wider border ${
            !isGatewayOffline
              ? 'bg-emerald-950/50 text-emerald-400 border-emerald-700/60'
              : 'bg-red-950/60 text-cyber-red border-cyber-red/60'
          }`}
        >
          {isGatewayOffline ? 'GATEWAY OFFLINE' : 'GATEWAY ONLINE'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0b0d14] border border-[#232736] p-4 cut-corner-xs">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
            <span className="uppercase tracking-wider">Motor de Inferencia</span>
            <Activity className="w-4 h-4 text-cyber-red" />
          </div>
          <div className="text-lg font-bold text-white">{engineOnline ? 'ACTIVO' : 'INACTIVO'}</div>
          <div className="text-[11px] text-gray-500 mt-1 truncate">
            Modelo: {activeModelName || 'Ninguno seleccionado'}
          </div>
        </div>

        <div className="bg-[#0b0d14] border border-[#232736] p-4 cut-corner-xs">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
            <span className="uppercase tracking-wider">Modelos Instalados</span>
            <Cpu className="w-4 h-4 text-cyber-red" />
          </div>
          <div className="text-lg font-bold text-white">{installedModelsCount}</div>
          <div className="text-[11px] text-gray-500 mt-1">Disponibles en almacenamiento local</div>
        </div>

        <div className="bg-[#0b0d14] border border-[#232736] p-4 cut-corner-xs">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
            <span className="uppercase tracking-wider">Sesión Administrativa</span>
            <ShieldCheck className="w-4 h-4 text-cyber-red" />
          </div>
          <div className="text-lg font-bold text-white uppercase">{currentUser.role}</div>
          <div className="text-[11px] text-gray-500 mt-1 truncate">{currentUser.email}</div>
        </div>
      </div>

      <div>
        <h2 className="text-xs font-tech uppercase tracking-widest text-gray-400 mb-3">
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
                className="text-left bg-[#0b0d14] hover:bg-[#111521] border border-[#232736] hover:border-cyber-red/70 p-4 cut-corner-sm transition-colors cursor-pointer group flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Icon className="w-5 h-5 text-cyber-red group-hover:scale-105 transition-transform" />
                    <span className="text-[10px] font-tech uppercase tracking-wider px-1.5 py-0.5 bg-[#050508] border border-[#232736] text-gray-400">
                      {mod.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white group-hover:text-cyber-red transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-gray-400 mt-1 leading-relaxed">{mod.description}</p>
                </div>
                <div className="text-[11px] text-cyber-red font-tech uppercase tracking-wider">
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
