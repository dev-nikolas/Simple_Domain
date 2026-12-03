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
    <section className="border border-[#232736] bg-[#0b0d14] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white">Sesiones Activas</h2>
        {hasCloud && (
          <button
            type="button"
            onClick={onLogoutAll}
            disabled={busy}
            className="px-3 py-1.5 bg-[#16080c] hover:bg-cyber-red/20 border border-cyber-red/60 text-red-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar en otros dispositivos</span>
          </button>
        )}
      </div>
      {sessions.length > 0 ? (
        <ul className="space-y-1 text-xs text-gray-300">
          {sessions.map((s) => (
            <li key={s.id} className="flex justify-between border border-[#1e2232] bg-[#07090f] px-3 py-1.5">
              <span>{s.device || 'Dispositivo'} {s.current ? '(actual)' : ''}</span>
              <span className="text-gray-500">
                {s.ip || ''} {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString() : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-gray-400 font-sans">Sesión actual activa en este navegador.</p>
      )}
    </section>

    <section className="border border-cyber-red/40 bg-[#0b0d14] p-4 space-y-3">
      <h2 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
        <Shield className="w-3.5 h-3.5 text-cyber-red" />
        <span>Derechos Habeas Data — Ley 1581 de 2012</span>
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-400 font-sans">
          Descarga una copia portable de tus datos personales en formato JSON.
        </p>
        <button
          type="button"
          onClick={onExportData}
          disabled={busy}
          className="px-3 py-1.5 bg-[#121521] hover:border-cyber-red border border-[#232736] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-cyber-red" />
          <span>Exportar mis datos (JSON)</span>
        </button>
      </div>
      <form onSubmit={onDeleteAccount} className="pt-3 border-t border-[#1e2232] flex flex-wrap items-center justify-between gap-3">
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
            <span className="text-xs text-gray-400 font-sans">
              Elimina los datos locales del perfil almacenados en este navegador.
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={busy}
          className="px-3 py-1.5 bg-red-950/60 hover:bg-cyber-red border border-cyber-red text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Eliminar mi cuenta</span>
        </button>
      </form>
    </section>
  </>
);
