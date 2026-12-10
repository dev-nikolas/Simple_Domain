/**
 * Simple Domain — Conectores y Herramientas (/admin/connectors y /user/connectors)
 * Consulta /v1/connectors con Bearer token; modo solo lectura para userRole === 'user'.
 */

import React from 'react';
import { Lock, Plus, RefreshCw, Search, X } from 'lucide-react';
import { BaseConnectorsSection } from './sections/BaseConnectorsSection';
import { ConnectorToolsCatalogSection } from './sections/ConnectorsCatalogSection';
import { ExternalMcpPanel } from '../components/abilities/ExternalMcpPanel';
import { OpenAiSdkPanel } from '../components/models/OpenAiSdkPanel';
import { FILTER_CHIPS, useConnectorsView } from './sections/useConnectorsView';

export interface ConnectorsViewProps {
  userRole?: string;
}

export const ConnectorsView: React.FC<ConnectorsViewProps> = ({ userRole = 'user' }) => {
  const vm = useConnectorsView(userRole);

  return (
    <div className="flex-1 overflow-y-auto bg-canvas text-gray-200 px-4 sm:px-8 py-7 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">Conectores</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
                <span className="font-mono">{vm.activeCount}</span> activos en chat
              </span>
              {vm.readOnly && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface border border-white/10 text-gray-300 text-xs font-medium">
                  <Lock className="w-3 h-3 text-accent-soft" />
                  Solo lectura
                </span>
              )}
            </div>
            <p className="text-sm text-gray-400">
              {vm.readOnly
                ? 'Conectores y capacidades activas disponibles para tus conversaciones.'
                : 'Activa o agrupa los conectores que el asistente puede usar en carpetas, documentos, red y MCP.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={vm.fetchConnectors} disabled={vm.isLoading} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5 disabled:opacity-50">
              <RefreshCw className={`w-3.5 h-3.5 ${vm.isLoading ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </button>
            {!vm.readOnly && (
              <button type="button" onClick={() => vm.setShowExternalMcp((v) => !v)} className={`px-4 py-2 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer flex items-center gap-1.5 ${vm.showExternalMcp ? 'bg-surface-elevated hover:bg-surface-hover border border-white/10 text-white' : 'bg-accent-muted hover:bg-accent text-white'}`}>
                {vm.showExternalMcp ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{vm.showExternalMcp ? 'Cerrar MCP externo' : 'Conectar MCP'}</span>
              </button>
            )}
          </div>
        </div>

        {!vm.readOnly && vm.showExternalMcp && <ExternalMcpPanel />}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_CHIPS.map((chip) => (
              <button key={chip.id} type="button" onClick={() => vm.setFilter(chip.id)} className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer ${vm.filter === chip.id ? 'bg-accent-muted text-white' : 'bg-surface border border-white/10 text-gray-400 hover:text-white hover:border-white/20'}`}>
                {chip.label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input type="text" value={vm.search} onChange={(e) => vm.setSearch(e.target.value)} placeholder="Buscar conector..." className="w-full pl-9 pr-4 py-2 rounded-full bg-surface border border-white/10 focus:border-accent-muted text-xs text-gray-200 placeholder-gray-500 outline-none transition-colors" />
          </div>
        </div>

        {vm.error && (
          <div role="alert" className="px-4 py-3 rounded-2xl bg-accent-muted/15 border border-accent/40 text-xs text-danger-soft flex flex-wrap items-center justify-between gap-3">
            <span>{vm.error}</span>
            <button
              type="button"
              onClick={vm.fetchConnectors}
              disabled={vm.isLoading}
              className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 font-medium transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              {vm.isLoading ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        )}

        {vm.filter !== 'connectors' && (
          <ConnectorToolsCatalogSection tools={vm.filteredTools} isLoading={vm.isLoading} search={vm.search} readOnly={vm.readOnly} onToggle={vm.handleToggle} onTogglePack={vm.handleTogglePack} onRunTest={vm.handleRunTest} />
        )}
        {(vm.filter === 'all' || vm.filter === 'connectors') && <BaseConnectorsSection items={vm.visibleBaseConnectors} />}
        {(vm.filter === 'all' || vm.filter === 'connectors') && <OpenAiSdkPanel />}
      </div>
    </div>
  );
};
