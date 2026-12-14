import React, { useEffect, useState } from 'react';
import { HardDrive, RefreshCw } from 'lucide-react';
import { fetchSystemStorage } from '../../services/storageApi';
import type { StorageBreakdownResponse } from '../../types/runtimeBudget';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export const StorageBreakdownCard: React.FC = () => {
  const [data, setData] = useState<StorageBreakdownResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchSystemStorage());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el almacenamiento');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const items = data
    ? [
        { label: 'Modelos GGUF (.gguf)', bytes: data.breakdown.modelsGgufBytes, cls: 'text-emerald-300' },
        { label: 'Modelos RELIC (.relic)', bytes: data.breakdown.modelsRelicBytes, cls: 'text-sky-300' },
        { label: 'Descargas en Staging', bytes: data.breakdown.stagingBytes, cls: 'text-amber-300' },
        { label: 'Cartuchos de conocimiento', bytes: data.breakdown.cartridgesBytes, cls: 'text-purple-300' },
        { label: 'Archivos temporales', bytes: data.breakdown.tempBytes, cls: 'text-gray-300' },
      ]
    : [];

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-accent-soft" />
          <h3 className="text-sm font-semibold text-white">Desglose de Almacenamiento Local</h3>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="px-3 py-1 rounded-full bg-surface-elevated border border-white/10 text-xs text-gray-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {error && <div className="text-xs text-amber-300">{error}</div>}

      {data && (
        <>
          <div className="text-xs text-gray-400">
            Espacio libre disponible: <span className="font-mono text-white font-semibold">{formatBytes(data.freeDiskBytes)}</span> de {formatBytes(data.totalDiskBytes)}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            {items.map((it) => (
              <div key={it.label} className="rounded-xl bg-canvas border border-white/10 p-3 space-y-1">
                <div className="text-[11px] text-gray-400 leading-tight">{it.label}</div>
                <div className={`text-sm font-mono font-semibold ${it.cls}`}>{formatBytes(it.bytes)}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
};
