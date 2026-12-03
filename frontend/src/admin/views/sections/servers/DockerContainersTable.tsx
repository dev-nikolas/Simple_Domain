import React from 'react';
import { Box } from 'lucide-react';
import { DockerContainerStats } from '../../../../services/controlPlaneService';
import { formatServerStatusBadge } from './ServerHealthGrid';

const KNOWN_CONTAINER_ORDER = [
  'relic_engine_local',
  'agentic_gateway',
  'relic_control_plane',
  'relic_postgres',
  'relic_redis',
  'relic_frontend',
];

const fmtDec = (val: number | null | undefined, suffix = ''): string =>
  typeof val === 'number' && Number.isFinite(val) ? `${val.toFixed(1)}${suffix}` : '—';

const fmtInt = (val: number | null | undefined): string =>
  typeof val === 'number' && Number.isFinite(val) ? Math.round(val).toLocaleString() : '—';

function normalizeContainerName(name: string): string {
  return name.replace(/^\/+/, '').trim();
}

function getContainerBadgeClass(status: string): string {
  const normalized = status.trim().toLowerCase();
  if (normalized === 'running' || normalized.startsWith('up')) {
    return formatServerStatusBadge('online');
  }
  if (normalized === 'restarting' || normalized === 'paused') {
    return formatServerStatusBadge('degraded');
  }
  return formatServerStatusBadge(normalized);
}

function formatPairMb(first: number | null | undefined, second: number | null | undefined, sep = ' / '): string {
  const hasFirst = typeof first === 'number' && Number.isFinite(first);
  const hasSecond = typeof second === 'number' && Number.isFinite(second);
  if (!hasFirst && !hasSecond) return '—';
  return `${fmtDec(first)}${sep}${fmtDec(second)} MB`;
}

export interface DockerContainersTableProps {
  containers: DockerContainerStats[];
}

export const DockerContainersTable: React.FC<DockerContainersTableProps> = ({ containers }) => {
  const sortedContainers = [...containers].sort((a, b) => {
    const idxA = KNOWN_CONTAINER_ORDER.indexOf(normalizeContainerName(a.name));
    const idxB = KNOWN_CONTAINER_ORDER.indexOf(normalizeContainerName(b.name));
    const rankA = idxA === -1 ? KNOWN_CONTAINER_ORDER.length : idxA;
    const rankB = idxB === -1 ? KNOWN_CONTAINER_ORDER.length : idxB;
    if (rankA !== rankB) return rankA - rankB;
    return a.name.localeCompare(b.name);
  });

  return (
    <section className="rounded-lg bg-[#0B0D14] border border-[#232736] overflow-hidden font-mono">
      <div className="px-5 py-3.5 border-b border-[#232736] flex items-center justify-between">
        <h2 className="font-tech font-bold text-sm text-white uppercase tracking-wider flex items-center gap-2">
          <Box className="w-4 h-4 text-cyber-red" />
          <span>Contenedores Docker ({containers.length})</span>
        </h2>
        <span className="text-[11px] text-gray-400">Docker Engine · Recursos por servicio</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#050508] text-gray-400 uppercase text-[10px] border-b border-[#232736]">
            <tr>
              <th className="px-4 py-3">Contenedor</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">CPU %</th>
              <th className="px-4 py-3 text-right">RAM / Límite</th>
              <th className="px-4 py-3 text-right">Net I/O (RX / TX)</th>
              <th className="px-4 py-3 text-right">Block I/O (R / W)</th>
              <th className="px-4 py-3 text-right">PIDs</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#232736]">
            {sortedContainers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No hay contenedores Docker reportados o telemetría de socket no disponible.
                </td>
              </tr>
            ) : (
              sortedContainers.map((c) => {
                const displayName = normalizeContainerName(c.name) || c.id;
                return (
                  <tr key={c.id || displayName} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{displayName}</div>
                      {c.id && (
                        <div className="text-[10px] text-gray-500">{c.id.slice(0, 12)}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded border uppercase font-bold ${getContainerBadgeClass(c.status)}`}
                      >
                        {c.status || 'unknown'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-gray-200">{fmtDec(c.cpuPercent, '%')}</td>
                    <td className="px-4 py-3 text-right text-gray-300">
                      {formatPairMb(c.memoryUsedMb, c.memoryLimitMb)}
                    </td>
                    <td className="px-4 py-3 text-right text-cyan-300">
                      {formatPairMb(c.netRxMb, c.netTxMb)}
                    </td>
                    <td className="px-4 py-3 text-right text-purple-300">
                      {formatPairMb(c.blockReadMb, c.blockWriteMb)}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-300">{fmtInt(c.pids)}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
