import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface RegisterServerTokenResultProps {
  createdToken: string;
  createdNodeName: string | null;
  onDone: () => void;
}

export const RegisterServerTokenResult: React.FC<RegisterServerTokenResultProps> = ({
  createdToken,
  createdNodeName,
  onDone,
}) => {
  const [copiedToken, setCopiedToken] = useState(false);

  const handleCopyToken = async () => {
    try {
      await navigator.clipboard.writeText(createdToken);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200">
        Nodo <strong>{createdNodeName}</strong> registrado correctamente. Copia el{' '}
        <code className="font-mono">nodeToken</code> para autenticar el agente de métricas en el servidor remoto:
      </div>

      <div className="flex items-center gap-2 bg-canvas border border-white/10 rounded-xl p-3">
        <code className="flex-1 text-xs font-mono text-cyan-300 break-all select-all">{createdToken}</code>
        <button
          type="button"
          onClick={() => void handleCopyToken()}
          className="px-3 py-1.5 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs text-gray-200 font-medium flex items-center gap-1 cursor-pointer shrink-0 transition-all duration-200"
        >
          {copiedToken ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Copiado</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onDone}
          className="px-5 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-all duration-200 cursor-pointer"
        >
          Listo
        </button>
      </div>
    </div>
  );
};
