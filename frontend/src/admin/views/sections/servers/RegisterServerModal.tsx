import React, { useState } from 'react';
import { Server, X } from 'lucide-react';
import { RegisterServerTokenResult } from './RegisterServerTokenResult';

export interface RegisterServerModalProps {
  isOpen: boolean;
  isRegistering: boolean;
  createdToken: string | null;
  createdNodeName: string | null;
  onClose: () => void;
  onSubmit: (payload: { name: string; host: string; port?: number; role: string }) => Promise<void>;
}

export const RegisterServerModal: React.FC<RegisterServerModalProps> = ({
  isOpen,
  isRegistering,
  createdToken,
  createdNodeName,
  onClose,
  onSubmit,
}) => {
  const [nodeName, setNodeName] = useState('');
  const [nodeHost, setNodeHost] = useState('');
  const [nodePort, setNodePort] = useState('3100');
  const [nodeRole, setNodeRole] = useState('worker');

  if (!isOpen) return null;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const portNum = Number(nodePort);
    await onSubmit({
      name: nodeName.trim(),
      host: nodeHost.trim(),
      port: Number.isFinite(portNum) && portNum > 0 ? portNum : undefined,
      role: nodeRole.trim() || 'worker',
    });
    setNodeName('');
    setNodeHost('');
    setNodePort('3100');
    setNodeRole('worker');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
      <div className="bg-surface border border-white/10 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm text-white tracking-tight flex items-center gap-2">
            <Server className="w-4 h-4 text-relic-muted" />
            <span>Conectar nuevo servidor</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdToken ? (
          <RegisterServerTokenResult
            createdToken={createdToken}
            createdNodeName={createdNodeName}
            onDone={onClose}
          />
        ) : (
          <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">Nombre del nodo</label>
              <input
                type="text"
                required
                value={nodeName}
                onChange={(e) => setNodeName(e.target.value)}
                placeholder="ej: gpu-worker-02"
                className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-relic-accent transition-colors"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-300 mb-1">Host / IP</label>
                <input
                  type="text"
                  required
                  value={nodeHost}
                  onChange={(e) => setNodeHost(e.target.value)}
                  placeholder="10.0.1.24"
                  className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-relic-accent transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-300 mb-1">Puerto</label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={nodePort}
                  onChange={(e) => setNodePort(e.target.value)}
                  className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-relic-accent transition-colors"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">Rol</label>
              <select
                value={nodeRole}
                onChange={(e) => setNodeRole(e.target.value)}
                className="w-full bg-canvas border border-white/10 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-relic-accent transition-colors"
              >
                <option value="worker">worker (Inferencia)</option>
                <option value="gateway">gateway (Proxy)</option>
                <option value="storage">storage (Modelos)</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs text-gray-200 font-medium transition-all duration-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isRegistering}
                className="px-5 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover disabled:opacity-50 text-relic-accent-fg text-xs font-medium transition-all duration-200 cursor-pointer"
              >
                {isRegistering ? 'Registrando...' : 'Registrar nodo'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
