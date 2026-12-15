import React, { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Network, Rocket } from 'lucide-react';
import { controlPlaneService, ControlPlaneUser } from '../services/controlPlaneService';
import { fetchSetupStatus } from '../services/setupApi';
import { acceptInvitation } from '../services/rbacAndAuditApi';
import { TOKEN_KEY, USER_KEY } from '../services/controlPlaneAuth';
import type { SetupStatus } from '../types/setup';
import { ConnectionProfileCard } from '../components/connection/ConnectionProfileCard';
import { AuthForm } from './AuthForm';
import { AuthRegisterSuccess } from './AuthRegisterSuccess';

interface AuthViewProps {
  initialMode?: 'login' | 'register';
  onBackToLanding: () => void;
  onOpenSetup?: () => void;
  onAuthSuccess: (user: ControlPlaneUser) => void;
}

export const AuthView: React.FC<AuthViewProps> = ({ initialMode = 'login', onBackToLanding, onOpenSetup, onAuthSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [showConnectionPanel, setShowConnectionPanel] = useState(false);
  const [inviteToken] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('invite')?.trim() || '';
    } catch {
      return '';
    }
  });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registeredUser, setRegisteredUser] = useState<ControlPlaneUser | null>(null);
  const [verificationToken, setVerificationToken] = useState('');
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchSetupStatus()
      .then((st) => {
        if (!active) return;
        setSetupStatus(st);
        if (st.registrationMode === 'private' && mode === 'register') {
          setMode('login');
        }
      })
      .catch(() => {
        // Control plane might be offline; keep normal login fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (inviteToken) {
        const res = await acceptInvitation({ token: inviteToken, name: name.trim(), password });
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        onAuthSuccess(res.user);
      } else if (mode === 'login') {
        const res = await controlPlaneService.login(email.trim(), password);
        onAuthSuccess(res.user);
      } else {
        const res = await controlPlaneService.register(name.trim(), email.trim(), password);
        setRegisteredUser(res.user);
        setVerificationToken(res.verificationToken ?? '');
        setEmailVerified(Boolean(res.user.emailVerified));
        setVerifyError(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyEmail = async () => {
    const token = verificationToken.trim();
    if (!token) {
      setVerifyError('Ingresa el token de verificación.');
      return;
    }
    setVerifyError(null);
    setIsVerifyingEmail(true);
    try {
      const res = await controlPlaneService.verifyEmail(token);
      setEmailVerified(true);
      if (res.user) setRegisteredUser(res.user);
      else if (registeredUser) setRegisteredUser({ ...registeredUser, emailVerified: true });
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'No se pudo verificar el correo');
    } finally {
      setIsVerifyingEmail(false);
    }
  };

  const heading = inviteToken
    ? 'Aceptar invitación'
    : registeredUser
      ? 'Cuenta creada'
      : mode === 'login'
        ? 'Iniciar sesión'
        : 'Crear cuenta';
  const subtitle = inviteToken
    ? 'Activa tu cuenta corporativa asignando tu nombre y contraseña fuerte (mín. 12 caracteres).'
    : registeredUser
      ? registeredUser.email
      : mode === 'login'
        ? 'Usa tu cuenta del Control Plane de RELIC para continuar.'
        : 'Las cuentas nuevas se crean como usuario pendiente de activación.';

  return (
    <div className="min-h-screen w-full bg-relic-bg text-relic-text font-sans flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[820px] h-[480px] " />
      </div>

      <div className="relative z-10 w-full max-w-4xl rounded-card bg-relic-surface-1 border border-relic-border p-7 sm:p-10 shadow-[0_12px_48px_rgba(0,0,0,0.5)] animate-m3-enter">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-start">
          <div className="md:col-span-5 space-y-6">
            <button type="button" onClick={onBackToLanding} className="inline-flex items-center gap-1.5 text-xs font-medium text-relic-muted hover:text-relic-text transition-all duration-200 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al inicio</span>
            </button>
            <div className="space-y-4">
              <img src="/relic_mark.svg" alt="RELIC" className="w-11 h-11 object-contain" />
              <div className="space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-relic-text tracking-tight">{heading}</h1>
                <p className="text-sm text-relic-muted leading-relaxed">{subtitle}</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 space-y-6">
            {setupStatus?.requiresSetup ? (
              <div className="rounded-card bg-relic-bg p-6 space-y-4">
                <div className="flex items-center gap-2.5 text-relic-muted">
                  <Rocket className="w-5 h-5" />
                  <h2 className="text-base font-semibold text-relic-text">Instancia nueva sin configurar</h2>
                </div>
                <p className="text-xs text-relic-muted leading-relaxed">
                  Aún no existe una cuenta de administrador. Completa el asistente inicial de 4 pasos para generar secretos criptográficos, crear el Admin raíz y verificar los servicios.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenSetup?.()}
                  className="px-6 py-2.5 rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Rocket className="w-4 h-4" />
                  <span>Iniciar configuración</span>
                </button>
              </div>
            ) : registeredUser ? (
              <AuthRegisterSuccess
                emailVerified={emailVerified}
                verifyError={verifyError}
                isVerifyingEmail={isVerifyingEmail}
                verificationToken={verificationToken}
                onVerificationTokenChange={setVerificationToken}
                onVerifyEmail={() => void handleVerifyEmail()}
                onContinue={() => onAuthSuccess(registeredUser)}
              />
            ) : inviteToken ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 rounded-control bg-relic-danger-subtle border border-relic-danger/40 text-xs text-relic-danger">{error}</div>
                )}
                <div>
                  <label className="block text-xs font-medium text-relic-muted mb-1">Nombre completo</label>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" className="w-full bg-relic-bg border border-relic-border rounded-control px-4 py-2.5 text-sm text-relic-text" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-relic-muted mb-1">Contraseña fuerte (mín. 12 caracteres)</label>
                  <input type="password" required minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••••" className="w-full bg-relic-bg border border-relic-border rounded-control px-4 py-2.5 text-sm text-relic-text" />
                </div>
                <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-sm font-medium cursor-pointer">
                  {isSubmitting ? 'Activando…' : 'Activar cuenta invitada'}
                </button>
              </form>
            ) : (
              <>
                <AuthForm
                  mode={mode}
                  name={name}
                  email={email}
                  password={password}
                  isSubmitting={isSubmitting}
                  error={error}
                  allowRegister={setupStatus?.registrationMode !== 'private'}
                  onNameChange={setName}
                  onEmailChange={setEmail}
                  onPasswordChange={setPassword}
                  onSubmit={handleSubmit}
                  onToggleMode={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}
                />
                <div className="pt-2 border-t border-relic-border">
                  <button
                    type="button"
                    onClick={() => setShowConnectionPanel((v) => !v)}
                    className="w-full flex items-center justify-between text-xs text-relic-muted hover:text-relic-text py-1 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Network className="w-3.5 h-3.5 text-relic-muted" />
                      <span>Conectar a red local o VPS + SSH</span>
                    </span>
                    {showConnectionPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {showConnectionPanel && (
                    <div className="mt-3">
                      <ConnectionProfileCard compact readOnlyHint />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthView;
