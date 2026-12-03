import React, { useState } from 'react';
import { AlertCircle, KeyRound, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { controlPlaneService, ControlPlaneUser } from '../services/controlPlaneService';

interface ForcePasswordChangeModalProps {
  userEmail?: string;
  onPasswordChanged: (user: ControlPlaneUser) => void;
  onLogout?: () => void;
}

export const ForcePasswordChangeModal: React.FC<ForcePasswordChangeModalProps> = ({
  userEmail,
  onPasswordChanged,
  onLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      const updatedUser = await controlPlaneService.changePassword(currentPassword, newPassword);
      onPasswordChanged(updatedUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la contraseña.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050508]/95 backdrop-blur-sm text-gray-200 font-mono flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pwd-title"
    >
      <div className="w-full max-w-md bg-[#0B0D14] border border-[#232736] rounded-lg p-6 shadow-2xl">
        <div className="flex items-center gap-2.5 mb-2">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
          <h2 id="force-pwd-title" className="font-tech font-bold text-lg text-white uppercase tracking-wider">
            Cambio de Contraseña Requerido
          </h2>
        </div>
        <p className="text-xs text-gray-400 mb-5">
          {userEmail ? `Cuenta: ${userEmail}. ` : ''}
          Por seguridad, debes establecer una nueva contraseña (mínimo 8 caracteres) antes de continuar.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded bg-red-950/40 border border-red-500/40 text-xs text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-cyber-red shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] text-gray-400 uppercase mb-1.5">Contraseña actual</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-gray-400 uppercase mb-1.5">Nueva contraseña (mín. 8 caracteres)</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-gray-400 uppercase mb-1.5">Confirmar nueva contraseña</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la nueva contraseña"
                className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[#232736] text-xs text-gray-400 hover:text-white hover:border-gray-600 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión</span>
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="ml-auto px-4 py-2 rounded bg-cyber-red hover:bg-red-600 disabled:opacity-50 text-xs font-bold text-white uppercase tracking-wider transition-colors cursor-pointer"
            >
              {isSubmitting ? 'Guardando…' : 'Actualizar Contraseña'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
