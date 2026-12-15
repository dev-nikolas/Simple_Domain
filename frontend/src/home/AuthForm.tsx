import React from 'react';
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
}) => (
  <div className="space-y-6">
    {error && (
      <div className="p-4 rounded-card bg-relic-danger-subtle border border-relic-danger/40 text-sm text-relic-danger flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-relic-muted shrink-0 mt-0.5" />
        <span>{error}</span>
      </div>
    )}

    <form onSubmit={onSubmit} className="space-y-4">
      {mode === 'register' && (
        <div>
          <label className="block text-xs font-medium text-relic-muted mb-1.5">Nombre completo</label>
          <div className="relative">
            <UserIcon className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input type="text" required value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="Tu nombre" className={INPUT_CLASS} />
          </div>
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-relic-muted mb-1.5">
          {mode === 'login' ? 'Usuario o correo electrónico' : 'Correo electrónico'}
        </label>
        <div className="relative">
          <Mail className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type={mode === 'login' ? 'text' : 'email'}
            required
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder={mode === 'login' ? 'admin, usuario o correo@relic.local' : 'usuario@relic.local'}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-relic-muted mb-1.5">Contraseña</label>
        <div className="relative">
          <Lock className="w-4 h-4 text-relic-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input type="password" required minLength={4} value={password} onChange={(e) => onPasswordChange(e.target.value)} placeholder="••••••••" className={INPUT_CLASS} />
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-3">
        {allowRegister ? (
          <button type="button" onClick={onToggleMode} className="text-sm font-medium text-relic-muted hover:text-relic-text transition-all duration-200 text-left">
            {mode === 'login' ? 'Crear una cuenta' : 'Ya tengo una cuenta'}
          </button>
        ) : <div />}
        <button type="submit" disabled={isSubmitting} className="px-7 py-2.5 bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-relic-accent-fg text-sm font-medium rounded-control transition-all duration-200 ">
          {isSubmitting ? 'Procesando...' : mode === 'login' ? 'Entrar' : 'Registrarse'}
        </button>
      </div>
    </form>
  </div>
);
