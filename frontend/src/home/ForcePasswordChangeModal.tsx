import React, { useState } from 'react';
import { AlertCircle, KeyRound, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { controlPlaneService, ControlPlaneUser } from '../services/controlPlaneService';

interface ForcePasswordChangeModalProps {
  userEmail?: string;
  onPasswordChanged: (user: ControlPlaneUser) => void;
  onLogout?: () => void;
}

const INPUT_CLASS =
  'w-full bg-relic-bg border border-relic-border focus-within:border-relic-accent focus:ring-2 focus:ring-relic-accent rounded-control pl-10 pr-4 py-2.5 text-sm text-relic-text placeholder:text-relic-muted/60 outline-none transition-all duration-200';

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
      className="fixed inset-0 z-50 bg-relic-bg/90 backdrop-blur-md text-relic-text font-sans flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pwd-title"
    >
      <div className="w-full max-w-md bg-relic-surface-1 border border-relic-border rounded-card p-7 shadow-[0_12px_48px_rgba(0,0,0,0.55)] animate-m3-enter">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-control bg-relic-warn-subtle border border-transparent flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4 text-relic-warn" />
          </div>
          <h2 id="force-pwd-title" className="font-semibold text-base text-relic-text tracking-tight">
            Cambio de contraseña requerido
          </h2>
        </div>
        <p className="text-sm text-relic-muted mb-6 leading-relaxed">
          {userEmail ? `Cuenta: ${userEmail}. ` : ''}
          Por seguridad, debes establecer una nueva contraseña (mínimo 8 caracteres) antes de
          continuar.
        </p>

        {error && (
          <div className="mb-4 p-4 rounded-card bg-relic-danger-subtle border border-relic-danger/40 text-sm text-relic-danger flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-relic-muted shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-relic-muted mb-1.5">
              Contraseña actual
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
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
            <label className="block text-xs font-medium text-relic-muted mb-1.5">
              Nueva contraseña (mín. 8 caracteres)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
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
            <label className="block text-xs font-medium text-relic-muted mb-1.5">
              Confirmar nueva contraseña
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-control bg-relic-bg hover:bg-relic-surface-2 text-xs font-medium text-relic-muted hover:text-relic-text transition-all duration-200 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión</span>
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="ml-auto px-6 py-2.5 rounded-control bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-sm font-medium text-relic-accent-fg transition-all duration-200 cursor-pointer "
            >
              {isSubmitting ? 'Guardando…' : 'Actualizar contraseña'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
