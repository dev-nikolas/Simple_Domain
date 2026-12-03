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
  <section className="rounded-lg bg-[#0B0D14] border border-[#232736] overflow-hidden">
    <div className="px-5 py-3.5 border-b border-[#232736] flex items-center justify-between">
      <h2 className="font-tech font-bold text-sm text-white uppercase tracking-wider flex items-center gap-2">
        <HardDrive className="w-4 h-4 text-cyber-red" />
        <span>Nodos Conectados ({nodes.length})</span>
      </h2>
      <span className="text-[11px] text-gray-400">Escalado horizontal</span>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="bg-[#050508] text-gray-400 uppercase text-[10px] border-b border-[#232736]">
          <tr>
            <th className="px-4 py-3">Nodo</th>
            <th className="px-4 py-3">Host / Rol</th>
            <th className="px-4 py-3">Estado</th>
            <th className="px-4 py-3 text-right">CPU %</th>
            <th className="px-4 py-3 text-right">RAM</th>
            <th className="px-4 py-3 text-right">VRAM</th>
            <th className="px-4 py-3 text-right">Disco</th>
            <th className="px-4 py-3 text-right">Cola / Slots</th>
            <th className="px-4 py-3 text-right">tok/s</th>
            <th className="px-4 py-3 text-right">Latencia</th>
            <th className="px-4 py-3 text-right">Última señal</th>
            <th className="px-4 py-3 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#232736]">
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
              const lastSeen = node.metrics?.recordedAt || node.lastSeenAt;

              return (
                <tr key={node.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-semibold text-white">{node.name}</td>
                  <td className="px-4 py-3 text-gray-400">
                    <div>
                      {node.host}
                      {node.port ? `:${node.port}` : ''}
                    </div>
                    <div className="text-[10px] text-gray-500 uppercase">{node.role}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded border uppercase font-bold ${formatServerStatusBadge(node.status)}`}>
                      {node.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-gray-200">{cpu !== null ? `${cpu.toFixed(1)}%` : '—'}</td>
                  <td className="px-4 py-3 text-right text-gray-300">
                    {memUsed !== null && memTotal !== null
                      ? `${(memUsed / 1024).toFixed(1)} / ${(memTotal / 1024).toFixed(1)} GB`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-purple-300">{formatVram(vramMb)}</td>
                  <td className="px-4 py-3 text-right text-gray-300">
                    {diskUsed !== null && diskTotal !== null ? `${diskUsed.toFixed(1)} / ${diskTotal.toFixed(1)} GB` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-amber-300">
                    {formatQueueSlots(queueDepth, slotsBusy, slotsTotal)}
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-300">{formatTokPerSec(tokPerSec)}</td>
                  <td className="px-4 py-3 text-right text-cyan-300">
                    {latency !== null ? `${Math.round(latency)} ms` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-400 text-[11px]">
                    {formatTimestampTime(lastSeen)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteNode(node)}
                      className="px-2.5 py-1 rounded text-[11px] border border-red-600/40 text-red-400 hover:bg-red-950/60 inline-flex items-center gap-1 cursor-pointer"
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
