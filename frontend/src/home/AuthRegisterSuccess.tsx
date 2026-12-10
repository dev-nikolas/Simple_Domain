import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

interface AuthRegisterSuccessProps {
  emailVerified: boolean;
  verifyError: string | null;
  isVerifyingEmail: boolean;
  verificationToken: string;
  onVerificationTokenChange: (value: string) => void;
  onVerifyEmail: () => void;
  onContinue: () => void;
}

export const AuthRegisterSuccess: React.FC<AuthRegisterSuccessProps> = ({
  emailVerified, verifyError, isVerifyingEmail, verificationToken, onVerificationTokenChange, onVerifyEmail, onContinue,
}) => (
  <div className="space-y-4">
    <div className="flex items-center gap-2.5 text-sm text-emerald-400 font-medium">
      <CheckCircle2 className="w-5 h-5 shrink-0" />
      <span>Registro completado correctamente</span>
    </div>

    <div className="p-4 rounded-2xl bg-canvas border border-white/10 space-y-3">
      <div className="text-xs font-medium text-ink-primary">Verificación de correo</div>
      {emailVerified ? (
        <div className="flex items-center gap-2 text-sm text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Correo verificado correctamente.</span>
        </div>
      ) : (
        <>
          {verifyError && <div className="text-xs text-red-300">{verifyError}</div>}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={verificationToken}
              onChange={(e) => onVerificationTokenChange(e.target.value)}
              placeholder="Token de verificación"
              className="flex-1 min-w-0 bg-surface border border-white/10 focus:border-accent rounded-xl px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-secondary/60 outline-none transition-all duration-200"
            />
            <button
              type="button"
              disabled={isVerifyingEmail || !verificationToken.trim()}
              onClick={onVerifyEmail}
              className="px-4 py-2.5 rounded-full bg-surface hover:bg-surface-elevated border border-white/10 text-ink-primary text-xs font-medium disabled:opacity-50 shrink-0 transition-all duration-200"
            >
              {isVerifyingEmail ? 'Verificando...' : 'Verificar correo'}
            </button>
          </div>
        </>
      )}
    </div>

    <button
      type="button"
      onClick={onContinue}
      className="w-full py-3 bg-accent-muted hover:bg-accent text-white text-sm font-medium rounded-full transition-all duration-200 inline-flex items-center justify-center gap-2 shadow-[0_4px_20px_rgba(158,42,59,0.28)]"
    >
      <span>Continuar a la consola</span>
      <ArrowRight className="w-4 h-4" />
    </button>
  </div>
);
