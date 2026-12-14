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
  'w-full rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none px-3.5 py-2.5 text-sm text-gray-100';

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
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-white">3. Políticas de Acceso y Red</h2>
        <p className="text-xs text-gray-400">
          Define el nombre de la instancia, orígenes CORS permitidos, registro y aislamiento de red.
        </p>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-300">Nombre de la instancia</label>
          <input
            type="text"
            value={instanceName}
            onChange={(e) => onInstanceNameChange(e.target.value)}
            placeholder="Simple Domain"
            className={INPUT_CLS}
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-300">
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
          <label className="block text-xs font-medium text-gray-300">Modo de registro de usuarios</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onRegistrationModeChange('private')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                registrationMode === 'private'
                  ? 'bg-accent-muted/20 border-accent-muted text-white'
                  : 'bg-canvas border-white/10 text-gray-400'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Privado (Recomendado)</span>
              </div>
              <div className="text-[11px] opacity-80 mt-0.5">Solo el Admin crea o invita cuentas.</div>
            </button>
            <button
              type="button"
              onClick={() => onRegistrationModeChange('open')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                registrationMode === 'open'
                  ? 'bg-accent-muted/20 border-accent-muted text-white'
                  : 'bg-canvas border-white/10 text-gray-400'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                <span>Abierto</span>
              </div>
              <div className="text-[11px] opacity-80 mt-0.5">Permite registro público en /login.</div>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-gray-300">Modo de red</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNetworkModeChange('local_only')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                networkMode === 'local_only'
                  ? 'bg-accent-muted/20 border-accent-muted text-white'
                  : 'bg-canvas border-white/10 text-gray-400'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>Solo Local / Air-Gapped</span>
              </div>
              <div className="text-[11px] opacity-80 mt-0.5">Sin llamadas salientes a proveedores Cloud.</div>
            </button>
            <button
              type="button"
              onClick={() => onNetworkModeChange('hybrid')}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                networkMode === 'hybrid'
                  ? 'bg-accent-muted/20 border-accent-muted text-white'
                  : 'bg-canvas border-white/10 text-gray-400'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                <span>Híbrido (Local + VPS/Cloud)</span>
              </div>
              <div className="text-[11px] opacity-80 mt-0.5">Permite modelos Local, VPS y Cloud con cuotas.</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
