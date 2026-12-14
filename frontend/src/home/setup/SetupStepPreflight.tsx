import React from 'react';
import { CheckCircle2, Cpu, Database, HardDrive, RefreshCw, Server, XCircle } from 'lucide-react';
import type { SetupPreflightReport } from '../../types/setup';

interface SetupStepPreflightProps {
  report: SetupPreflightReport | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function formatGb(bytes: number): string {
  return `${(bytes / (1024 ** 3)).toFixed(1)} GB`;
}

export const SetupStepPreflight: React.FC<SetupStepPreflightProps> = ({
  report,
  loading,
  error,
  onRefresh,
}) => {
  const checks = report
    ? [
        { label: 'Control Plane / PostgreSQL', ok: report.postgres.ok, detail: report.postgres.error || 'Conectado', Icon: Database },
        { label: 'Redis Cache / Rate Limiter', ok: report.redis.ok, detail: report.redis.error || 'PONG', Icon: Server },
        {
          label: 'Motor de Inferencia',
          ok: report.engineOnline,
          detail: report.engineOnline ? `En línea${report.engineWarmedUp ? ' (warmed)' : ''}` : 'Apagado o no iniciado',
          Icon: Cpu,
        },
        {
          label: 'Espacio en disco (Modelos)',
          ok: report.diskFreeBytes > 0,
          detail: `${formatGb(report.diskFreeBytes)} libres de ${formatGb(report.diskTotalBytes)}`,
          Icon: HardDrive,
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-white">4. Verificación de Infraestructura</h2>
          <p className="text-xs text-gray-400">
            Estado de servicios base y perfil de hardware detectado antes de entrar a la consola.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="px-3 py-1.5 rounded-full bg-surface-elevated border border-white/10 text-xs text-gray-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Reverificar</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-xs text-amber-200">
          {error}
        </div>
      )}

      {loading && !report && (
        <div className="text-xs text-gray-400 font-mono py-6 text-center">Ejecutando preflight…</div>
      )}

      {report && (
        <div className="space-y-3">
          {checks.map((c) => {
            const Icon = c.Icon;
            return (
              <div
                key={c.label}
                className="flex items-center justify-between gap-3 rounded-xl bg-canvas border border-white/10 p-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 text-accent-soft" />
                  <div>
                    <div className="text-xs font-medium text-white">{c.label}</div>
                    <div className="text-[11px] text-gray-400">{c.detail}</div>
                  </div>
                </div>
                {c.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-amber-400 shrink-0" />
                )}
              </div>
            );
          })}

          {report.hardware?.profile && (
            <div className="rounded-xl bg-surface-elevated/60 border border-white/10 p-3.5 text-xs text-gray-300 space-y-1">
              <div className="font-medium text-white">Hardware detectado</div>
              <div>
                RAM total: <span className="font-mono">{report.hardware.profile.totalRamGB ?? '?'} GB</span> ·
                AVX2: <span className="font-mono">{report.hardware.profile.avx2 ? 'Sí' : 'No'}</span> ·
                Modelo sugerido: <span className="font-mono text-emerald-300">{report.hardware.profile.recommendedModelSlug || 'qwen2.5-1.5b-instruct'}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
