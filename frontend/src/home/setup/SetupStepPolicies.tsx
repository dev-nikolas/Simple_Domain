import React from 'react';
import { Globe, Lock, Shield } from 'lucide-react';

interface SetupStepPoliciesProps {
  instanceName: string;
  allowedOrigins: string;
  registrationMode: 'private' | 'open';
  networkMode: 'local_only' | 'hybrid';
  onInstanceNameChange: (val: string) => void;
  onAllowedOriginsChange: (val: string) => void;
  onRegistrationModeChange: (val: 'private' | 'open') => void;
  onNetworkModeChange: (val: 'local_only' | 'hybrid') => void;
}

const INPUT_CLS =
  'w-full rounded-control bg-relic-bg border border-relic-border focus:border-relic-border outline-none px-4 py-2.5 text-sm text-relic-text';

export const SetupStepPolicies: React.FC<SetupStepPoliciesProps> = ({
  instanceName,
  allowedOrigins,
  registrationMode,
  networkMode,
  onInstanceNameChange,
  onAllowedOriginsChange,
  onRegistrationModeChange,
  onNetworkModeChange,
}) => {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-relic-text">3. Políticas de Acceso y Red</h2>
        <p className="text-xs text-relic-muted">
          Define el nombre de la instancia, orígenes CORS permitidos, registro y aislamiento de red.
        </p>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-relic-text">Nombre de la instancia</label>
          <input
            type="text"
            value={instanceName}
            onChange={(e) => onInstanceNameChange(e.target.value)}
            placeholder="Simple Domain"
            className={INPUT_CLS}
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-relic-text">
            Orígenes permitidos (ALLOWED_ORIGINS, separados por coma)
          </label>
          <input
            type="text"
            value={allowedOrigins}
            onChange={(e) => onAllowedOriginsChange(e.target.value)}
            placeholder="https://ia.miempresa.com, http://127.0.0.1:5173"
            className={INPUT_CLS}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-relic-text">Modo de registro de usuarios</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onRegistrationModeChange('private')}
              className={`p-3 rounded-control border text-left cursor-pointer transition-colors ${
                registrationMode === 'private'
                  ? 'bg-relic-surface-2 border-relic-border text-relic-text'
                  : 'bg-relic-bg border-relic-border text-relic-muted'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Privado (Recomendado)</span>
              </div>
              <div className="text-xs opacity-80 mt-0.5">Solo el Admin crea o invita cuentas.</div>
            </button>
            <button
              type="button"
              onClick={() => onRegistrationModeChange('open')}
              className={`p-3 rounded-control border text-left cursor-pointer transition-colors ${
                registrationMode === 'open'
                  ? 'bg-relic-surface-2 border-relic-border text-relic-text'
                  : 'bg-relic-bg border-relic-border text-relic-muted'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                <span>Abierto</span>
              </div>
              <div className="text-xs opacity-80 mt-0.5">Permite registro público en /login.</div>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-relic-text">Modo de red</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNetworkModeChange('local_only')}
              className={`p-3 rounded-control border text-left cursor-pointer transition-colors ${
                networkMode === 'local_only'
                  ? 'bg-relic-surface-2 border-relic-border text-relic-text'
                  : 'bg-relic-bg border-relic-border text-relic-muted'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>Solo Local / Air-Gapped</span>
              </div>
              <div className="text-xs opacity-80 mt-0.5">Sin llamadas salientes a proveedores Cloud.</div>
            </button>
            <button
              type="button"
              onClick={() => onNetworkModeChange('hybrid')}
              className={`p-3 rounded-control border text-left cursor-pointer transition-colors ${
                networkMode === 'hybrid'
                  ? 'bg-relic-surface-2 border-relic-border text-relic-text'
                  : 'bg-relic-bg border-relic-border text-relic-muted'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                <span>Híbrido (Local + VPS/Cloud)</span>
              </div>
              <div className="text-xs opacity-80 mt-0.5">Permite modelos Local, VPS y Cloud con cuotas.</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
