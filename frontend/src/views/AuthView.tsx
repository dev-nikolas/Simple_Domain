import React, { useState } from 'react';
import { ArrowLeft, Lock, Mail, User as UserIcon, AlertCircle, Terminal } from 'lucide-react';
import { controlPlaneService, ControlPlaneUser } from '../services/controlPlaneService';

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res =
        mode === 'login'
          ? await controlPlaneService.login(email.trim(), password)
          : await controlPlaneService.register(name.trim(), email.trim(), password);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación');
    } finally {
      setIsSubmitting(false);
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
              <label className="block text-[11px] text-gray-400 uppercase mb-1.5">
                Nombre completo
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] text-gray-400 uppercase mb-1.5">
              {mode === 'login' ? 'Usuario o correo electrónico' : 'Correo electrónico'}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={mode === 'login' ? 'text' : 'email'}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={mode === 'login' ? 'admin, usuario o correo@relic.local' : 'usuario@relic.local'}
                className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-gray-400 uppercase mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#050508] border border-[#232736] focus:border-cyber-red rounded pl-9 pr-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 bg-cyber-red hover:bg-red-600 disabled:opacity-50 text-white text-xs font-tech uppercase tracking-widest rounded transition-colors"
          >
            {isSubmitting
              ? 'Procesando...'
              : mode === 'login'
              ? 'Entrar'
              : 'Registrarse'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#232736] text-center text-xs text-gray-400">
          {mode === 'login' ? (
            <>
              ¿No tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className="text-cyber-red hover:underline font-bold"
              >
                Regístrate aquí
              </button>
            </>
          ) : (
            <>
              ¿Ya tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="text-cyber-red hover:underline font-bold"
              >
                Inicia sesión
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthView;
