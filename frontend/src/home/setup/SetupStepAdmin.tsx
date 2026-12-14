import React from 'react';
import { CheckCircle2, Circle, ShieldAlert } from 'lucide-react';

interface SetupStepAdminProps {
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  onNameChange: (val: string) => void;
  onEmailChange: (val: string) => void;
  onPasswordChange: (val: string) => void;
}

const INPUT_CLS =
  'w-full rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none px-3.5 py-2.5 text-sm text-gray-100';

export function evaluatePasswordStrength(pwd: string) {
  return {
    minLength: pwd.length >= 12,
    hasUpper: /[A-Z]/.test(pwd),
    hasLower: /[a-z]/.test(pwd),
    hasDigitOrSymbol: /[\d\W]/.test(pwd),
  };
}

export const SetupStepAdmin: React.FC<SetupStepAdminProps> = ({
  adminName,
  adminEmail,
  adminPassword,
  onNameChange,
  onEmailChange,
  onPasswordChange,
}) => {
  const checks = evaluatePasswordStrength(adminPassword);
  const items = [
    { ok: checks.minLength, label: 'Mínimo 12 caracteres' },
    { ok: checks.hasUpper, label: 'Al menos una mayúscula' },
    { ok: checks.hasLower, label: 'Al menos una minúscula' },
    { ok: checks.hasDigitOrSymbol, label: 'Un número o símbolo' },
  ];

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-white">2. Cuenta de Administrador Raíz</h2>
        <p className="text-xs text-gray-400">
          Esta cuenta se almacena con BCrypt factor 12 y gobierna la instancia.
        </p>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-300">Nombre completo</label>
          <input
            type="text"
            value={adminName}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="Administrador"
            className={INPUT_CLS}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-300">Correo electrónico</label>
          <input
            type="email"
            value={adminEmail}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder="admin@tuempresa.com"
            className={INPUT_CLS}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-300">Contraseña fuerte</label>
          <input
            type="password"
            value={adminPassword}
            onChange={(e) => onPasswordChange(e.target.value)}
            placeholder="••••••••••••"
            className={INPUT_CLS}
          />
        </div>
      </div>

      <div className="rounded-xl bg-canvas border border-white/10 p-3.5 space-y-2">
        <div className="text-[11px] font-medium text-gray-300 flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-accent-soft" />
          <span>Requisitos de seguridad</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {items.map((item) => (
            <div key={item.label} className="flex items-center gap-1.5 text-xs">
              {item.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-gray-500 shrink-0" />
              )}
              <span className={item.ok ? 'text-emerald-300' : 'text-gray-400'}>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
