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
    <div className="flex items-center gap-2.5 text-sm text-relic-ok font-medium">
      <CheckCircle2 className="w-5 h-5 shrink-0" />
      <span>Registro completado correctamente</span>
    </div>

    <div className="p-4 rounded-card bg-relic-bg space-y-3">
      <div className="text-xs font-medium text-relic-text">Verificación de correo</div>
      {emailVerified ? (
        <div className="flex items-center gap-2 text-sm text-relic-ok">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Correo verificado correctamente.</span>
        </div>
      ) : (
        <>
          {verifyError && <div className="text-xs text-relic-danger">{verifyError}</div>}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={verificationToken}
              onChange={(e) => onVerificationTokenChange(e.target.value)}
              placeholder="Token de verificación"
              className="flex-1 min-w-0 bg-relic-surface-1 border border-relic-border focus-within:border-relic-accent rounded-control px-4 py-2.5 text-sm text-relic-text placeholder:text-relic-muted/60 outline-none transition-all duration-200"
            />
            <button
              type="button"
              disabled={isVerifyingEmail || !verificationToken.trim()}
              onClick={onVerifyEmail}
              className="px-4 py-2.5 rounded-control bg-relic-surface-1 hover:bg-relic-surface-2 border border-relic-border text-relic-text text-xs font-medium disabled:opacity-50 shrink-0 transition-all duration-200"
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
      className="w-full py-3 bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-sm font-medium rounded-control transition-all duration-200 inline-flex items-center justify-center gap-2 "
    >
      <span>Continuar a la consola</span>
      <ArrowRight className="w-4 h-4" />
    </button>
  </div>
);
