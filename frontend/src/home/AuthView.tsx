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
      if (res.user) {
        setRegisteredUser(res.user);
      } else if (registeredUser) {
        setRegisteredUser({ ...registeredUser, emailVerified: true });
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'No se pudo verificar el correo');
    } finally {
      setIsVerifyingEmail(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#050508] text-gray-200 font-mono flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none opacity-25">
        <div className="w-full h-full cyber-grid-bg opacity-30" />
      </div>

      <div className="relative z-10 w-full max-w-md bg-[#0B0D14] border border-[#232736] rounded-lg p-6 shadow-2xl">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white mb-6 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver al inicio</span>
        </button>

        {registeredUser ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <h1 className="font-tech font-bold text-lg text-white uppercase tracking-wider">Cuenta Creada</h1>
                <p className="text-[11px] text-gray-400">{registeredUser.email}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#050508] border border-emerald-500/35 space-y-2.5">
              <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-bold">
                Descarga Desktop Gratis ({release.tag})
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={release.windowsUrl}
                  download
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-tech font-bold uppercase transition-colors"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Windows .exe</span>
                  <Download className="w-3 h-3" />
                </a>
                <a
                  href={release.linuxUrl}
                  download
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#141824] hover:bg-[#1C2233] text-gray-100 border border-[#232736] text-[11px] font-tech font-bold uppercase transition-colors"
                >
                  <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Linux .AppImage</span>
                  <Download className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#050508] border border-[#232736] space-y-2.5">
              <div className="text-[11px] uppercase tracking-wider text-gray-300 font-bold">Verificación de correo</div>
              {emailVerified ? (
                <div className="flex items-center gap-2 text-xs text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Correo verificado correctamente.</span>
                </div>
              ) : (
                <>
                  {verifyError && <div className="text-[11px] text-red-300">{verifyError}</div>}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={verificationToken}
                      onChange={(e) => setVerificationToken(e.target.value)}
                      placeholder="Token de verificación"
                      className="flex-1 min-w-0 bg-[#0B0D14] border border-[#232736] focus:border-cyber-red rounded px-2.5 py-1.5 text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      disabled={isVerifyingEmail || !verificationToken.trim()}
                      onClick={() => void handleVerifyEmail()}
                      className="px-3 py-1.5 rounded bg-[#141824] hover:bg-[#1C2233] border border-emerald-500/40 text-emerald-300 text-xs font-bold disabled:opacity-50 shrink-0"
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
              className="w-full py-2.5 bg-cyber-red hover:bg-red-600 text-white text-xs font-tech uppercase tracking-widest rounded transition-colors flex items-center justify-center gap-2"
            >
              <span>Continuar a la consola</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2.5 mb-2">
              <Terminal className="w-5 h-5 text-cyber-red" />
              <h1 className="font-tech font-bold text-xl text-white uppercase tracking-wider">
                {mode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
              </h1>
            </div>
            <p className="text-xs text-gray-400 mb-6">
              {mode === 'login'
                ? 'Ingresa tus credenciales del Control Plane.'
                : 'Las cuentas nuevas se crean como usuario pendiente de activación.'}
            </p>

            {error && (
              <div className="mb-4 p-3 rounded bg-red-950/40 border border-red-500/40 text-xs text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-cyber-red shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-[11px] text-gray-400 uppercase mb-1.5">Nombre completo</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none" />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-gray-400 uppercase mb-1.5">
                  {mode === 'login' ? 'Usuario o correo electrónico' : 'Correo electrónico'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input type={mode === 'login' ? 'text' : 'email'} required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={mode === 'login' ? 'admin, usuario o correo@relic.local' : 'usuario@relic.local'} className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 uppercase mb-1.5">Contraseña</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input type="password" required minLength={4} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none" />
                </div>
              </div>

              <button type="submit" disabled={isSubmitting} className="w-full py-2.5 bg-cyber-red hover:bg-red-600 disabled:opacity-50 text-white text-xs font-tech uppercase tracking-widest rounded transition-colors">
                {isSubmitting ? 'Procesando...' : mode === 'login' ? 'Entrar' : 'Registrarse'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[#232736] text-center text-xs text-gray-400">
              {mode === 'login' ? (
                <>
                  ¿No tienes cuenta?{' '}
                  <button type="button" onClick={() => { setMode('register'); setError(null); }} className="text-cyber-red hover:underline font-bold">Regístrate aquí</button>
                </>
              ) : (
                <>
                  ¿Ya tienes cuenta?{' '}
                  <button type="button" onClick={() => { setMode('login'); setError(null); }} className="text-cyber-red hover:underline font-bold">Inicia sesión</button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AuthView;
