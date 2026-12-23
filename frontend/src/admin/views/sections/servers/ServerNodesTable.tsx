import React from 'react';
import { HardDrive, Trash2 } from 'lucide-react';
import { ServerNode } from '../../../../services/controlPlaneService';
import { formatServerStatusBadge } from './ServerHealthGrid';
import {
  formatQueueSlots,
  formatTimestampTime,
  formatTokPerSec,
  formatVram,
} from './serverMetricFormatters';

type NumericNodeMetricKey =
  | 'cpuPercent'
  | 'memoryUsedMb'
  | 'memoryTotalMb'
  | 'diskUsedGb'
  | 'diskTotalGb'
  | 'latencyMs'
  | 'vramMb'
  | 'queueDepth'
  | 'slotsBusy'
  | 'slotsTotal'
  | 'tokPerSec';

function getNodeMetric(node: ServerNode, key: NumericNodeMetricKey): number | null {
  const fromSnapshot = node.metrics?.[key];
  if (typeof fromSnapshot === 'number' && Number.isFinite(fromSnapshot)) return fromSnapshot;
  const direct = node[key];
  return typeof direct === 'number' && Number.isFinite(direct) ? direct : null;
}

export interface ServerNodesTableProps {
  nodes: ServerNode[];
  isLoading: boolean;
  onDeleteNode: (node: ServerNode) => void;
}

export const ServerNodesTable: React.FC<ServerNodesTableProps> = ({ nodes, isLoading, onDeleteNode }) => (
  <section data-testid="admin-servers-table" className="rounded-card bg-relic-surface-1 border border-relic-border overflow-hidden transition-all duration-200">
    <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
      <h2 className="font-semibold text-sm text-white tracking-tight flex items-center gap-2">
        <HardDrive className="w-4 h-4 text-relic-muted" />
        <span>Nodos Conectados <span className="font-mono text-gray-400">({nodes.length})</span></span>
      </h2>
      <span className="text-xs text-gray-400">Escalado horizontal</span>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="bg-canvas text-gray-400 uppercase text-xs tracking-wider border-b border-white/10">
          <tr>
            <th className="px-4 py-3 font-medium">Nodo</th>
            <th className="px-4 py-3 font-medium">Host / Rol</th>
            <th className="px-4 py-3 font-medium">Estado</th>
            <th className="px-4 py-3 font-medium text-right">CPU %</th>
            <th className="px-4 py-3 font-medium text-right">RAM</th>
            <th className="px-4 py-3 font-medium text-right">VRAM</th>
            <th className="px-4 py-3 font-medium text-right">Disco</th>
            <th className="px-4 py-3 font-medium text-right">Cola / Slots</th>
            <th className="px-4 py-3 font-medium text-right">tok/s</th>
            <th className="px-4 py-3 font-medium text-right">Latencia</th>
            <th className="px-4 py-3 font-medium text-right">Última señal</th>
            <th className="px-4 py-3 font-medium text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {nodes.length === 0 ? (
            <tr>
              <td colSpan={12} className="px-4 py-8 text-center text-gray-500">
                {isLoading ? 'Cargando nodos del clúster...' : 'No hay nodos externos registrados todavía.'}
              </td>
            </tr>
          ) : (
            nodes.map((node) => {
              const cpu = getNodeMetric(node, 'cpuPercent');
              const memUsed = getNodeMetric(node, 'memoryUsedMb');
              const memTotal = getNodeMetric(node, 'memoryTotalMb');
              const vramMb = getNodeMetric(node, 'vramMb');
              const diskUsed = getNodeMetric(node, 'diskUsedGb');
              const diskTotal = getNodeMetric(node, 'diskTotalGb');
              const queueDepth = getNodeMetric(node, 'queueDepth');
              const slotsBusy = getNodeMetric(node, 'slotsBusy');
              const slotsTotal = getNodeMetric(node, 'slotsTotal');
              const tokPerSec = getNodeMetric(node, 'tokPerSec');
              const latency = getNodeMetric(node, 'latencyMs');
              const lastSeen = node.metrics?.recordedAt || node.metrics?.timestamp || node.recordedAt || node.timestamp || node.lastSeenAt;

              return (
                <tr key={node.id} className="hover:bg-surface-raised transition-colors">
                  <td className="px-4 py-3.5 font-semibold text-white">{node.name}</td>
                  <td className="px-4 py-3.5 text-gray-400">
                    <div className="font-mono">
                      {node.host}
                      {node.port ? `:${node.port}` : ''}
                    </div>
                    <div className="text-xs text-gray-500 uppercase">{node.role}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`text-xs px-2.5 py-0.5 rounded-full border uppercase font-medium ${formatServerStatusBadge(node.status)}`}>
                      {node.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-gray-200">{cpu !== null ? `${cpu.toFixed(1)}%` : '—'}</td>
                  <td className="px-4 py-3.5 text-right font-mono text-gray-300">
                    {memUsed !== null && memTotal !== null
                      ? `${(memUsed / 1024).toFixed(1)} / ${(memTotal / 1024).toFixed(1)} GB`
                      : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-purple-300">{formatVram(vramMb)}</td>
                  <td className="px-4 py-3.5 text-right font-mono text-gray-300">
                    {diskUsed !== null && diskTotal !== null ? `${diskUsed.toFixed(1)} / ${diskTotal.toFixed(1)} GB` : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-amber-300">
                    {formatQueueSlots(queueDepth, slotsBusy, slotsTotal)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-emerald-300">{formatTokPerSec(tokPerSec)}</td>
                  <td className="px-4 py-3.5 text-right font-mono text-cyan-300">
                    {latency !== null ? `${Math.round(latency)} ms` : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-gray-400 text-xs">
                    {formatTimestampTime(lastSeen)}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteNode(node)}
                      className="px-3 py-1 rounded-full text-xs font-medium bg-relic-danger-subtle hover:bg-relic-danger-subtle border border-relic-danger/40 text-danger-soft inline-flex items-center gap-1 transition-all duration-200 cursor-pointer"
                      title="Eliminar nodo"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Eliminar</span>
                    </button>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  </section>
);
