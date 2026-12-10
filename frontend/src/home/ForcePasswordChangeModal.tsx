import React, { useState } from 'react';
import { AlertCircle, KeyRound, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { controlPlaneService, ControlPlaneUser } from '../services/controlPlaneService';

interface ForcePasswordChangeModalProps {
  userEmail?: string;
  onPasswordChanged: (user: ControlPlaneUser) => void;
  onLogout?: () => void;
}

const INPUT_CLASS =
  'w-full bg-[#0d0e11] border border-white/10 focus:border-[#b83244] focus:ring-2 focus:ring-[#b83244]/20 rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#e8eaed] placeholder:text-[#9aa0a6]/60 outline-none transition-all duration-200';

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
      className="fixed inset-0 z-50 bg-[#0d0e11]/90 backdrop-blur-md text-[#e8eaed] font-sans flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pwd-title"
    >
      <div className="w-full max-w-md bg-[#14161c] border border-white/10 rounded-3xl p-7 shadow-[0_12px_48px_rgba(0,0,0,0.55)] animate-m3-enter">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-400/25 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4 text-amber-300" />
          </div>
          <h2 id="force-pwd-title" className="font-semibold text-lg text-[#e8eaed] tracking-tight">
            Cambio de contraseña requerido
          </h2>
        </div>
        <p className="text-sm text-[#9aa0a6] mb-5 leading-relaxed">
          {userEmail ? `Cuenta: ${userEmail}. ` : ''}
          Por seguridad, debes establecer una nueva contraseña (mínimo 8 caracteres) antes de
          continuar.
        </p>

        {error && (
          <div className="mb-4 p-3.5 rounded-2xl bg-[#9e2a3b]/15 border border-[#b83244]/40 text-sm text-red-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#cf475a] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#9aa0a6] mb-1.5">
              Contraseña actual
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#9aa0a6] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9aa0a6] mb-1.5">
              Nueva contraseña (mín. 8 caracteres)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#9aa0a6] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9aa0a6] mb-1.5">
              Confirmar nueva contraseña
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#9aa0a6] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la nueva contraseña"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0d0e11] hover:bg-[#1a1d24] border border-white/10 text-xs font-medium text-[#9aa0a6] hover:text-[#e8eaed] transition-all duration-200 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión</span>
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="ml-auto px-5 py-2.5 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] disabled:opacity-50 text-sm font-medium text-white transition-all duration-200 cursor-pointer shadow-[0_4px_16px_rgba(158,42,59,0.28)]"
            >
              {isSubmitting ? 'Guardando…' : 'Actualizar contraseña'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
