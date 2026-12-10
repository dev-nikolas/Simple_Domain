import React from 'react';
import { CheckCircle2, Clock, Cpu, FolderGit2, GitBranch, SlidersHorizontal, Terminal } from 'lucide-react';

export interface BaseConnectorItem {
  id: string;
  name: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  status: 'connected' | 'soon';
  statusLabel: string;
}

export const SYSTEM_CONNECTORS: BaseConnectorItem[] = [
  {
    id: 'workspace-fs',
    name: 'Carpetas locales seguras',
    description: 'Lectura, creación y edición controlada dentro de las carpetas que autorices.',
    icon: FolderGit2,
    status: 'connected',
    statusLabel: 'Activo',
  },
  {
    id: 'relic-mcp-kernel',
    name: 'Puente MCP local',
    description: 'Ejecución aislada de herramientas nativas y servidores MCP conectados.',
    icon: Terminal,
    status: 'connected',
    statusLabel: 'Conectado',
  },
  {
    id: 'relic-c99-engine',
    name: 'Motor local RELIC',
    description: 'Ejecuta tus modelos en este computador sin enviar datos fuera.',
    icon: Cpu,
    status: 'connected',
    statusLabel: 'Activo',
  },
  {
    id: 'git-vcs',
    name: 'Control de versiones Git',
    description: 'Consulta de ramas, diferencias e historial de cambios.',
    icon: GitBranch,
    status: 'soon',
    statusLabel: 'Próximamente',
  },
];

export const BaseConnectorsSection: React.FC<{ items: BaseConnectorItem[] }> = ({ items }) => (
  <section className="space-y-3 pt-2 font-sans">
    <div className="flex items-center gap-2 text-xs font-semibold text-gray-300">
      <SlidersHorizontal className="w-4 h-4 text-accent-soft" />
      <span>
        Conectores base <span className="font-mono text-gray-400">({items.length})</span>
      </span>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.id}
            className="p-4 rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 flex items-start gap-3.5"
          >
            <div className="p-2.5 rounded-xl bg-surface-elevated border border-white/10 shrink-0">
              <Icon className="w-4 h-4 text-gray-300" />
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white truncate">{item.name}</h3>
                {item.status === 'connected' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    {item.statusLabel}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                    <Clock className="w-3 h-3" />
                    {item.statusLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">{item.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  </section>
);
