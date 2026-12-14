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
        ? 'Usa tu cuenta del Control Plane de RELIC-OS para continuar.'
        : 'Las cuentas nuevas se crean como usuario pendiente de activación.';

  return (
    <div className="min-h-screen w-full bg-canvas text-ink-primary font-sans flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[820px] h-[480px] bg-[radial-gradient(ellipse_at_center,rgba(158,42,59,0.18),rgba(13,14,17,0)_72%)]" />
      </div>

      <div className="relative z-10 w-full max-w-4xl rounded-3xl bg-surface border border-white/10 p-7 sm:p-10 shadow-[0_12px_48px_rgba(0,0,0,0.5)] animate-m3-enter">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-start">
          <div className="md:col-span-5 space-y-5">
            <button type="button" onClick={onBackToLanding} className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary transition-all duration-200">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al inicio</span>
            </button>
            <div className="space-y-4">
              <img src="/relic_mark.svg" alt="RELIC-OS" className="w-11 h-11 object-contain" />
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-semibold text-ink-primary tracking-tight">{heading}</h1>
                <p className="text-sm text-ink-secondary leading-relaxed">{subtitle}</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 space-y-5">
            {setupStatus?.requiresSetup ? (
              <div className="rounded-2xl bg-canvas border border-accent-muted/40 p-6 space-y-4">
                <div className="flex items-center gap-2.5 text-accent-hover">
                  <Rocket className="w-5 h-5" />
                  <h2 className="text-base font-semibold text-white">Instancia nueva sin configurar</h2>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Aún no existe una cuenta de administrador. Completa el asistente inicial de 4 pasos para generar secretos criptográficos, crear el Admin raíz y verificar los servicios.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenSetup?.()}
                  className="px-5 py-2.5 rounded-full bg-accent-muted hover:bg-accent text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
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
                  <div className="p-3 rounded-xl bg-accent-muted/15 border border-accent/40 text-xs text-red-200">{error}</div>
                )}
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1">Nombre completo</label>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" className="w-full bg-canvas border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-ink-primary" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1">Contraseña fuerte (mín. 12 caracteres)</label>
                  <input type="password" required minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••••" className="w-full bg-canvas border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-ink-primary" />
                </div>
                <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 rounded-full bg-accent-muted hover:bg-accent text-white text-sm font-medium cursor-pointer">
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
                <div className="pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setShowConnectionPanel((v) => !v)}
                    className="w-full flex items-center justify-between text-xs text-ink-secondary hover:text-white py-1 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Network className="w-3.5 h-3.5 text-accent-soft" />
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
