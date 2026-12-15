import React from 'react';
import { Download, LogOut, Shield, Trash2 } from 'lucide-react';
import { ActiveSessionDevice } from '../../services/controlPlaneService';

interface UserProfilePrivacySectionProps {
  hasCloud: boolean;
  sessions: ActiveSessionDevice[];
  deletePwd: string;
  onDeletePwdChange: (v: string) => void;
  busy: boolean;
  onLogoutAll: () => void;
  onExportData: () => void;
  onDeleteAccount: (e: React.FormEvent) => void;
  inputCls: string;
}

export const UserProfilePrivacySection: React.FC<UserProfilePrivacySectionProps> = ({
  hasCloud,
  sessions,
  deletePwd,
  onDeletePwdChange,
  busy,
  onLogoutAll,
  onExportData,
  onDeleteAccount,
  inputCls,
}) => (
  <>
    <section className="rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-5 sm:p-6 space-y-4 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-white">Sesiones Activas</h2>
        {hasCloud && (
          <button
            type="button"
            onClick={onLogoutAll}
            disabled={busy}
            className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-relic-danger-subtle border border-white/10 hover:border-relic-border-strong text-red-200 text-xs font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar en otros dispositivos</span>
          </button>
        )}
      </div>
      {sessions.length > 0 ? (
        <ul className="space-y-2 text-xs text-gray-300">
          {sessions.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap justify-between gap-2 rounded-xl border border-white/10 bg-canvas px-4 py-2.5"
            >
              <span className="font-medium text-gray-200">
                {s.device || 'Dispositivo'}{' '}
                {s.current && (
                  <span className="ml-1.5 px-2 py-0.5 rounded-full text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Actual
                  </span>
                )}
              </span>
              <span className="font-mono text-xs text-gray-400">
                {s.ip || ''} {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString() : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs sm:text-sm text-gray-400">Sesión actual activa en este navegador.</p>
      )}
    </section>

    <section className="rounded-2xl bg-surface border border-relic-border hover:border-relic-border-strong transition-all duration-200 p-5 sm:p-6 space-y-4 font-sans">
      <h2 className="text-sm font-semibold text-white flex items-center gap-2">
        <Shield className="w-4 h-4 text-relic-muted" />
        <span>Derechos Habeas Data — Ley 1581 de 2012</span>
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-gray-400">
          Descarga una copia portable de tus datos personales en formato JSON.
        </p>
        <button
          type="button"
          onClick={onExportData}
          disabled={busy}
          className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5 text-relic-muted" />
          <span>Exportar mis datos (JSON)</span>
        </button>
      </div>
      <form
        onSubmit={onDeleteAccount}
        className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex-1 min-w-[200px]">
          {hasCloud ? (
            <input
              type="password"
              value={deletePwd}
              onChange={(e) => onDeletePwdChange(e.target.value)}
              placeholder="Contraseña para confirmar eliminación"
              className={inputCls}
            />
          ) : (
            <span className="text-xs sm:text-sm text-gray-400">
              Elimina los datos locales del perfil almacenados en este navegador.
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 transition-all duration-200 cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Eliminar mi cuenta</span>
        </button>
      </form>
    </section>
  </>
);
