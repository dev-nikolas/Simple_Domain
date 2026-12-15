import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { fetchSetupPreflight, initializeInstance } from '../../services/setupApi';
import { TOKEN_KEY, USER_KEY } from '../../services/controlPlaneAuth';
import type { ControlPlaneUser } from '../../services/controlPlaneService';
import type { SetupPreflightReport } from '../../types/setup';
import { SetupStepSecrets } from './SetupStepSecrets';
import { evaluatePasswordStrength, SetupStepAdmin } from './SetupStepAdmin';
import { SetupStepPolicies } from './SetupStepPolicies';
import { SetupStepPreflight } from './SetupStepPreflight';

interface SetupWizardViewProps {
  onBackToHome: () => void;
  onSetupComplete: (user: ControlPlaneUser) => void;
}

function generateClientSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const SetupWizardView: React.FC<SetupWizardViewProps> = ({
  onBackToHome,
  onSetupComplete,
}) => {
  const [step, setStep] = useState(1);
  const [locale, setLocale] = useState<'es' | 'en'>('es');
  const [jwtSecret, setJwtSecret] = useState(() => generateClientSecret());
  const [docSecret, setDocSecret] = useState(() => generateClientSecret());
  const [adminName, setAdminName] = useState('Administrador');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [instanceName, setInstanceName] = useState('Simple Domain');
  const [allowedOrigins, setAllowedOrigins] = useState('');
  const [registrationMode, setRegistrationMode] = useState<'private' | 'open'>('private');
  const [networkMode, setNetworkMode] = useState<'local_only' | 'hybrid'>('local_only');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preflight, setPreflight] = useState<SetupPreflightReport | null>(null);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [preflightError, setPreflightError] = useState<string | null>(null);
  const [completedUser, setCompletedUser] = useState<ControlPlaneUser | null>(null);

  const loadPreflight = async () => {
    setPreflightLoading(true);
    setPreflightError(null);
    try {
      setPreflight(await fetchSetupPreflight());
    } catch (err) {
      setPreflightError(err instanceof Error ? err.message : 'No se pudo consultar el preflight');
    } finally {
      setPreflightLoading(false);
    }
  };

  useEffect(() => {
    if (step === 4) void loadPreflight();
  }, [step]);

  const handleNext = async () => {
    setError(null);
    if (step === 2) {
      const checks = evaluatePasswordStrength(adminPassword);
      if (!adminEmail.includes('@') || !checks.minLength || !checks.hasUpper || !checks.hasLower || !checks.hasDigitOrSymbol) {
        setError('Ingresa un correo válido y una contraseña que cumpla todos los requisitos.');
        return;
      }
    }
    if (step === 3) {
      setSubmitting(true);
      try {
        const res = await initializeInstance({
          locale,
          jwtSecret,
          docSigningSecret: docSecret,
          adminName,
          adminEmail,
          adminPassword,
          instanceName,
          allowedOrigins,
          registrationMode,
          networkMode,
        });
        const adminUser: ControlPlaneUser = {
          id: res.admin.id,
          email: res.admin.email,
          name: res.admin.name,
          role: (res.admin.role as ControlPlaneUser['role']) || 'admin',
          cloudAccess: true,
          tokenLimit: null,
          activeAccount: true,
          createdAt: new Date().toISOString(),
        };
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(adminUser));
        setCompletedUser(adminUser);
        setStep(4);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al inicializar la instancia');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  return (
    <div className="min-h-screen w-full bg-relic-bg text-relic-text font-sans flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-card bg-relic-surface-1 border border-relic-border p-6 sm:p-8 shadow-[0_12px_48px_rgba(0,0,0,0.5)] space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs text-relic-muted hover:text-relic-text cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver al inicio</span>
          </button>
          <span className="text-xs font-mono text-relic-muted">Paso {step} de 4</span>
        </div>

        <div className="h-1.5 w-full rounded-badge bg-relic-surface-2 overflow-hidden">
          <div className="h-full bg-relic-accent transition-all duration-300" style={{ width: `${(step / 4) * 100}%` }} />
        </div>

        {step === 1 && (
          <SetupStepSecrets
            locale={locale}
            jwtSecret={jwtSecret}
            docSigningSecret={docSecret}
            onLocaleChange={setLocale}
            onJwtSecretChange={setJwtSecret}
            onDocSecretChange={setDocSecret}
            onRegenerate={() => { setJwtSecret(generateClientSecret()); setDocSecret(generateClientSecret()); }}
          />
        )}
        {step === 2 && (
          <SetupStepAdmin
            adminName={adminName}
            adminEmail={adminEmail}
            adminPassword={adminPassword}
            onNameChange={setAdminName}
            onEmailChange={setAdminEmail}
            onPasswordChange={setAdminPassword}
          />
        )}
        {step === 3 && (
          <SetupStepPolicies
            instanceName={instanceName}
            allowedOrigins={allowedOrigins}
            registrationMode={registrationMode}
            networkMode={networkMode}
            onInstanceNameChange={setInstanceName}
            onAllowedOriginsChange={setAllowedOrigins}
            onRegistrationModeChange={setRegistrationMode}
            onNetworkModeChange={setNetworkMode}
          />
        )}
        {step === 4 && (
          <SetupStepPreflight
            report={preflight}
            loading={preflightLoading}
            error={preflightError}
            onRefresh={() => void loadPreflight()}
          />
        )}

        {error && (
          <div className="rounded-control border border-relic-danger/40 bg-relic-danger-subtle p-3 text-xs text-relic-danger">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-relic-border">
          {step > 1 && step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="px-4 py-2 rounded-control bg-relic-surface-2 text-xs text-relic-text hover:text-relic-text cursor-pointer"
            >
              Anterior
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleNext()}
              className="px-6 py-2.5 rounded-control bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <span>{step === 3 ? (submitting ? 'Inicializando…' : 'Inicializar instancia') : 'Siguiente'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => completedUser && onSetupComplete(completedUser)}
              className="px-6 py-2.5 rounded-control bg-relic-ok hover:bg-relic-ok text-relic-text text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Entrar a la consola</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
