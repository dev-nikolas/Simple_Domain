import React, { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import {
  approveRunLedgerItem,
  listRunLedger,
  rejectRunLedgerItem,
  rollbackRunLedgerItem,
} from '../../services/runLedgerAndBackupApi';
import type { RunLedgerItem } from '../../types/runLedgerAndBackup';

interface RunLedgerPanelProps {
  isLocalMode?: boolean;
  hasToken?: boolean;
}

export const RunLedgerPanel: React.FC<RunLedgerPanelProps> = ({
  isLocalMode = false,
  hasToken = true,
}) => {
  const [items, setItems] = useState<RunLedgerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (isLocalMode || !hasToken) return;
    setLoading(true);
    setError(null);
    try {
      setItems(await listRunLedger());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar Run Ledger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [isLocalMode, hasToken]);

  const handleAction = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error ejecutando acción');
    }
  };

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-accent-soft" />
          <div>
            <h2 className="text-sm font-semibold text-white">Action Guard y Run Ledger</h2>
            <p className="text-[11px] text-gray-400">Revisión sobre diff antes de cambios externos y rollback cuando esté disponible.</p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="px-3 py-1 rounded-full bg-surface-elevated border border-white/10 text-xs text-gray-200 flex items-center gap-1.5 cursor-pointer">
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {isLocalMode || !hasToken ? (
        <p className="text-xs text-gray-400">Inicia sesión en la nube para revisar aprobaciones del Run Ledger.</p>
      ) : (
        <>
          {error && <div className="text-xs text-red-300">{error}</div>}
          {items.length === 0 ? (
            <p className="text-xs text-gray-400">Sin acciones pendientes o registradas en el Run Ledger.</p>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.id} className="rounded-xl bg-canvas border border-white/10 p-3.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">{item.actionType}</span>
                      <code className="text-[11px] font-mono text-gray-300">{item.target}</code>
                      <span className="px-2 py-0.5 rounded-full bg-white/5 font-mono text-[10px] text-amber-300">{item.status}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.status === 'pending_approval' && (
                        <>
                          <button type="button" onClick={() => void handleAction(() => approveRunLedgerItem(item.id))} className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] flex items-center gap-1 cursor-pointer">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Aprobar</span>
                          </button>
                          <button type="button" onClick={() => void handleAction(() => rejectRunLedgerItem(item.id, 'Rechazado desde UI'))} className="px-3 py-1 rounded-full bg-red-600/80 hover:bg-red-500 text-white text-[11px] flex items-center gap-1 cursor-pointer">
                            <XCircle className="w-3 h-3" />
                            <span>Rechazar</span>
                          </button>
                        </>
                      )}
                      {item.rollbackAvailable && (item.status === 'executed' || item.status === 'approved') && (
                        <button type="button" onClick={() => void handleAction(() => rollbackRunLedgerItem(item.id))} className="px-3 py-1 rounded-full bg-surface-elevated border border-white/10 text-amber-200 text-[11px] flex items-center gap-1 cursor-pointer">
                          <RotateCcw className="w-3 h-3" />
                          <span>Rollback</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {item.diffPreview && (
                    <pre className="rounded-lg bg-surface p-2.5 text-[11px] font-mono text-emerald-200 overflow-x-auto max-h-40">
                      {item.diffPreview}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
};
