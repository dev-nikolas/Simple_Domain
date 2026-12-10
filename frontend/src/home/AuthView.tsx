import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Lock,
  Mail,
  Monitor,
  Terminal,
  User as UserIcon,
} from 'lucide-react';
import {
  controlPlaneService,
  ControlPlaneUser,
  DesktopReleaseInfo,
} from '../services/controlPlaneService';

const DEFAULT_RELEASE: DesktopReleaseInfo = {
  tag: 'v1.0.0-desktop',
  windowsUrl: '/downloads/RELIC-Desktop-v1.0.0-win64.exe',
  linuxUrl: '/downloads/RELIC-Desktop-v1.0.0-x86_64.AppImage',
};

interface AuthViewProps {
  initialMode?: 'login' | 'register';
  onBackToLanding: () => void;
  onAuthSuccess: (user: ControlPlaneUser) => void;
}

const INPUT_CLASS =
  'w-full bg-[#0d0e11] border border-white/10 focus:border-[#b83244] focus:ring-2 focus:ring-[#b83244]/20 rounded-xl pl-10 pr-4 py-3 text-sm text-[#e8eaed] placeholder:text-[#9aa0a6]/60 outline-none transition-all duration-200';

export const AuthView: React.FC<AuthViewProps> = ({
  initialMode = 'login',
  onBackToLanding,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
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
  const [release, setRelease] = useState<DesktopReleaseInfo>(DEFAULT_RELEASE);

  useEffect(() => {
    if (!registeredUser) return;
    let active = true;
    controlPlaneService
      .getLatestRelease()
      .then((rel) => {
        if (active && rel?.tag) setRelease(rel);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [registeredUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (mode === 'login') {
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

  const heading = registeredUser
    ? 'Cuenta creada'
    : mode === 'login'
      ? 'Iniciar sesión'
      : 'Crear cuenta';

  const subtitle = registeredUser
    ? registeredUser.email
    : mode === 'login'
      ? 'Usa tu cuenta del Control Plane de RELIC-OS para continuar.'
      : 'Las cuentas nuevas se crean como usuario pendiente de activación.';

  return (
    <div className="min-h-screen w-full bg-[#0d0e11] text-[#e8eaed] font-sans flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[820px] h-[480px] bg-[radial-gradient(ellipse_at_center,rgba(158,42,59,0.18),rgba(13,14,17,0)_72%)]" />
      </div>

      <div className="relative z-10 w-full max-w-4xl rounded-3xl bg-[#14161c] border border-white/10 p-7 sm:p-10 shadow-[0_12px_48px_rgba(0,0,0,0.5)] animate-m3-enter">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-start">
          <div className="md:col-span-5 space-y-5">
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9aa0a6] hover:text-[#e8eaed] transition-all duration-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al inicio</span>
            </button>

            <div className="space-y-4">
              <img src="/relic_mark.svg" alt="RELIC-OS" className="w-11 h-11 object-contain" />
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-semibold text-[#e8eaed] tracking-tight">
                  {heading}
                </h1>
                <p className="text-sm text-[#9aa0a6] leading-relaxed">{subtitle}</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-7">
            {registeredUser ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 text-sm text-emerald-400 font-medium">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>Registro completado correctamente</span>
                </div>

                <div className="p-4 rounded-2xl bg-[#0d0e11] border border-white/10 space-y-3">
                  <div className="text-xs font-medium text-emerald-400">
                    Descarga Desktop Gratis ({release.tag})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <a
                      href={release.windowsUrl}
                      download
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white text-xs font-medium transition-all duration-200"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>Windows .exe</span>
                      <Download className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={release.linuxUrl}
                      download
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#14161c] hover:bg-[#1a1d24] text-[#e8eaed] border border-white/10 text-xs font-medium transition-all duration-200"
                    >
                      <Terminal className="w-3.5 h-3.5 text-[#cf475a]" />
                      <span>Linux .AppImage</span>
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#0d0e11] border border-white/10 space-y-3">
                  <div className="text-xs font-medium text-[#e8eaed]">Verificación de correo</div>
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
                          onChange={(e) => setVerificationToken(e.target.value)}
                          placeholder="Token de verificación"
                          className="flex-1 min-w-0 bg-[#14161c] border border-white/10 focus:border-[#b83244] rounded-xl px-3.5 py-2.5 text-sm text-[#e8eaed] placeholder:text-[#9aa0a6]/60 outline-none transition-all duration-200"
                        />
                        <button
                          type="button"
                          disabled={isVerifyingEmail || !verificationToken.trim()}
                          onClick={() => void handleVerifyEmail()}
                          className="px-4 py-2.5 rounded-full bg-[#14161c] hover:bg-[#1a1d24] border border-white/10 text-[#e8eaed] text-xs font-medium disabled:opacity-50 shrink-0 transition-all duration-200"
                        >
                          {isVerifyingEmail ? 'Verificando...' : 'Verificar correo'}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onAuthSuccess(registeredUser)}
                  className="w-full py-3 bg-[#9e2a3b] hover:bg-[#b83244] text-white text-sm font-medium rounded-full transition-all duration-200 inline-flex items-center justify-center gap-2 shadow-[0_4px_20px_rgba(158,42,59,0.28)]"
                >
                  <span>Continuar a la consola</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {error && (
                  <div className="p-3.5 rounded-2xl bg-[#9e2a3b]/15 border border-[#b83244]/40 text-sm text-red-200 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-[#cf475a] shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === 'register' && (
                    <div>
                      <label className="block text-xs font-medium text-[#9aa0a6] mb-1.5">Nombre completo</label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-[#9aa0a6] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" className={INPUT_CLASS} />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#9aa0a6] mb-1.5">
                      {mode === 'login' ? 'Usuario o correo electrónico' : 'Correo electrónico'}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#9aa0a6] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={mode === 'login' ? 'text' : 'email'}
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={mode === 'login' ? 'admin, usuario o correo@relic.local' : 'usuario@relic.local'}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#9aa0a6] mb-1.5">Contraseña</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#9aa0a6] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input type="password" required minLength={4} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className={INPUT_CLASS} />
                    </div>
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-3">
                    <button
                      type="button"
                      onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}
                      className="text-sm font-medium text-[#cf475a] hover:text-[#e8eaed] transition-all duration-200 text-left"
                    >
                      {mode === 'login' ? 'Crear una cuenta' : 'Ya tengo una cuenta'}
                    </button>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-7 py-2.5 bg-[#9e2a3b] hover:bg-[#b83244] disabled:opacity-50 text-white text-sm font-medium rounded-full transition-all duration-200 shadow-[0_4px_16px_rgba(158,42,59,0.28)]"
                    >
                      {isSubmitting ? 'Procesando...' : mode === 'login' ? 'Entrar' : 'Registrarse'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthView;
