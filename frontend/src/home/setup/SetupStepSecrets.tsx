import React, { useState } from 'react';
import { Check, Copy, KeyRound, RefreshCw } from 'lucide-react';

interface SetupStepSecretsProps {
  locale: 'es' | 'en';
  jwtSecret: string;
  docSigningSecret: string;
  onLocaleChange: (locale: 'es' | 'en') => void;
  onJwtSecretChange: (val: string) => void;
  onDocSecretChange: (val: string) => void;
  onRegenerate: () => void;
}

const INPUT_CLS =
  'w-full rounded-control bg-relic-bg border border-relic-border focus:border-relic-border outline-none px-4 py-2.5 text-xs font-mono text-relic-text';

export const SetupStepSecrets: React.FC<SetupStepSecretsProps> = ({
  locale,
  jwtSecret,
  docSigningSecret,
  onLocaleChange,
  onJwtSecretChange,
  onDocSecretChange,
  onRegenerate,
}) => {
  const [copiedKey, setCopiedKey] = useState<'jwt' | 'doc' | null>(null);

  const handleCopy = async (kind: 'jwt' | 'doc', value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(kind);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-relic-text">1. Idioma y Secretos Criptográficos</h2>
        <p className="text-xs text-relic-muted">
          Se generan claves independientes de 256 bits para firma JWT y documentos/cifrado en reposo.
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-relic-text">Idioma predeterminado</label>
        <div className="grid grid-cols-2 gap-2.5">
          {(['es', 'en'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => onLocaleChange(lang)}
              className={`px-4 py-2.5 rounded-control border text-xs font-medium cursor-pointer transition-colors ${
                locale === lang
                  ? 'bg-relic-surface-2 border-relic-border text-relic-text'
                  : 'bg-relic-bg border-relic-border text-relic-muted hover:text-relic-text'
              }`}
            >
              {lang === 'es' ? 'Español (es)' : 'English (en)'}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-relic-text flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-relic-muted" />
            <span>Secretos CSPRNG (256-bit)</span>
          </span>
          <button
            type="button"
            onClick={onRegenerate}
            className="text-xs text-relic-muted hover:underline flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Regenerar</span>
          </button>
        </div>

        <div className="space-y-1">
          <label className="block text-xs text-relic-muted">JWT Signing Secret</label>
          <div className="flex gap-2">
            <input type="text" value={jwtSecret} onChange={(e) => onJwtSecretChange(e.target.value)} className={INPUT_CLS} />
            <button
              type="button"
              onClick={() => void handleCopy('jwt', jwtSecret)}
              className="px-3 rounded-control bg-relic-surface-2 text-xs text-relic-text hover:text-relic-text cursor-pointer"
            >
              {copiedKey === 'jwt' ? <Check className="w-4 h-4 text-relic-ok" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs text-relic-muted">Document Signing Secret</label>
          <div className="flex gap-2">
            <input type="text" value={docSigningSecret} onChange={(e) => onDocSecretChange(e.target.value)} className={INPUT_CLS} />
            <button
              type="button"
              onClick={() => void handleCopy('doc', docSigningSecret)}
              className="px-3 rounded-control bg-relic-surface-2 text-xs text-relic-text hover:text-relic-text cursor-pointer"
            >
              {copiedKey === 'doc' ? <Check className="w-4 h-4 text-relic-ok" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
