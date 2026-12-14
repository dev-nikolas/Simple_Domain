import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, FileText, Search } from 'lucide-react';
import { exportAuditLogs, queryAuditLogs } from '../../services/rbacAndAuditApi';
import { RunLedgerPanel } from '../../components/guard/RunLedgerPanel';
import { AdminWorkspaceAndBackupCard } from '../components/security/AdminWorkspaceAndBackupCard';
import type { AuditLogsPage } from '../../types/rbacAndAudit';

interface AdminAuditViewProps {
  onBackToChat: () => void;
}

const INPUT_CLS =
  'rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none px-3 py-2 text-xs text-gray-100';

export const AdminAuditView: React.FC<AdminAuditViewProps> = ({ onBackToChat }) => {
  const [userId, setUserId] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditLogsPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      setData(await queryAuditLogs({ userId, action, from, to, page: targetPage, pageSize: 25 }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error consultando audit_logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(page);
  }, [page]);

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void load(1);
  };

  return (
    <main className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-4 sm:p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBackToChat} className="p-2 rounded-full bg-surface-elevated border border-white/10 text-gray-200 hover:text-white cursor-pointer">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl font-semibold text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-accent-soft" />
                <span>Visor de Auditoría (audit_logs)</span>
              </h1>
              <p className="text-xs text-gray-400">Eventos de seguridad, RBAC, invitaciones y configuración.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void exportAuditLogs('json', { userId, action, from, to })} className="px-3.5 py-2 rounded-full bg-surface-elevated border border-white/10 text-xs text-gray-200 hover:text-white flex items-center gap-1.5 cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              <span>Exportar JSON</span>
            </button>
            <button type="button" onClick={() => void exportAuditLogs('csv', { userId, action, from, to })} className="px-3.5 py-2 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleFilter} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 rounded-2xl bg-surface border border-white/10 p-4">
          <input type="text" value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="Actor / User ID" className={INPUT_CLS} />
          <input type="text" value={action} onChange={(e) => setAction(e.target.value)} placeholder="Acción (ej. rbac.)" className={INPUT_CLS} />
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={INPUT_CLS} />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={INPUT_CLS} />
          <button type="submit" disabled={loading} className="px-4 py-2 rounded-xl bg-accent-muted hover:bg-accent text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer">
            <Search className="w-3.5 h-3.5" />
            <span>Filtrar</span>
          </button>
        </form>

        {error && <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">{error}</div>}

        <div className="rounded-2xl bg-surface border border-white/10 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-canvas text-gray-400 border-b border-white/10">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Acción</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Objetivo</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(data?.items ?? []).map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2.5 font-mono text-[11px] text-gray-400">{new Date(item.timestamp).toLocaleString()}</td>
                  <td className="px-4 py-2.5 font-mono text-white">{item.action}</td>
                  <td className="px-4 py-2.5 font-mono text-gray-300">{item.actorId}</td>
                  <td className="px-4 py-2.5 font-mono text-gray-400">{item.targetId || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] ${item.success ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>
                      {item.success ? 'OK' : 'DENIED'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-gray-400 truncate max-w-xs">{item.detail || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data && (
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Total: {data.total} eventos</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 rounded-lg bg-surface border border-white/10 disabled:opacity-40 cursor-pointer">
                Anterior
              </button>
              <span className="px-2 py-1 font-mono">Página {data.page}</span>
              <button type="button" disabled={page * data.pageSize >= data.total} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded-lg bg-surface border border-white/10 disabled:opacity-40 cursor-pointer">
                Siguiente
              </button>
            </div>
          </div>
        )}

        <RunLedgerPanel />

        <AdminWorkspaceAndBackupCard />
      </div>
    </main>
  );
};
