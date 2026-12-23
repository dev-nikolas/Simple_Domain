import React, { useId } from 'react';
import { AlertCircle, Lock, Mail, User as UserIcon } from 'lucide-react';

interface AuthFormProps {
  mode: 'login' | 'register';
  name: string;
  email: string;
  password: string;
  isSubmitting: boolean;
  error: string | null;
  onNameChange: (v: string) => void;
  onEmailChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onToggleMode: () => void;
  allowRegister?: boolean;
}

const INPUT_CLASS =
  'w-full bg-relic-bg border border-relic-border focus-within:border-relic-accent focus:ring-2 focus:ring-relic-accent rounded-control pl-10 pr-4 py-3 text-sm text-relic-text placeholder:text-relic-muted/60 outline-none transition-all duration-200';

export const AuthForm: React.FC<AuthFormProps> = ({
  mode, name, email, password, isSubmitting, error, onNameChange, onEmailChange, onPasswordChange, onSubmit, onToggleMode, allowRegister = true,
}) => {
  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" data-testid="auth-error" className="p-4 rounded-card bg-relic-danger-subtle border border-relic-danger/40 text-sm text-relic-danger flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-relic-danger shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === 'register' && (
          <div>
            <label htmlFor={nameId} className="block text-xs font-medium text-relic-muted mb-1.5">Nombre completo</label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input id={nameId} type="text" required value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="Tu nombre" className={INPUT_CLASS} />
            </div>
          </div>
        )}

        <div>
          <label htmlFor={emailId} className="block text-xs font-medium text-relic-muted mb-1.5">
            {mode === 'login' ? 'Usuario o correo electrónico' : 'Correo electrónico'}
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id={emailId}
              data-testid="auth-email"
              type={mode === 'login' ? 'text' : 'email'}
              required
              autoComplete="username"
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              placeholder={mode === 'login' ? 'usuario o correo@ejemplo.com' : 'usuario@ejemplo.com'}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor={passwordId} className="block text-xs font-medium text-relic-muted mb-1.5">Contraseña</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id={passwordId}
              data-testid="auth-password"
              type="password"
              required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={mode === 'register' ? 8 : undefined}
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-3">
          {allowRegister ? (
            <button type="button" onClick={onToggleMode} className="text-sm font-medium text-relic-muted hover:text-relic-text transition-all duration-200 text-left">
              {mode === 'login' ? 'Crear una cuenta' : 'Ya tengo una cuenta'}
            </button>
          ) : <div />}
          <button type="submit" data-testid="auth-submit" disabled={isSubmitting} className="px-7 py-2.5 bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-relic-accent-fg text-sm font-medium rounded-control transition-all duration-200 cursor-pointer">
            {isSubmitting ? 'Procesando...' : mode === 'login' ? 'Entrar' : 'Registrarse'}
          </button>
        </div>
      </form>
    </div>
  );
};
