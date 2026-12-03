import React from 'react';
import { Cloud, CloudOff } from 'lucide-react';
import { CloudStrategy, ComposeProfile } from '../services/runtimeApi';

export interface RuntimeCloudSectionProps {
  isCloudRequested: boolean;
  cloudStrategy: CloudStrategy;
  setCloudStrategy: React.Dispatch<React.SetStateAction<CloudStrategy>>;
  cloudEndpointsText: string;
  setCloudEndpointsText: React.Dispatch<React.SetStateAction<string>>;
  cloudComposeProfile: ComposeProfile;
  setCloudComposeProfile: React.Dispatch<React.SetStateAction<ComposeProfile>>;
  cloudApiKeyRef: string;
  setCloudApiKeyRef: React.Dispatch<React.SetStateAction<string>>;
  fallbackToLocal: boolean;
  setFallbackToLocal: React.Dispatch<React.SetStateAction<boolean>>;
  stopContainersOnDeactivate: boolean;
  setStopContainersOnDeactivate: React.Dispatch<React.SetStateAction<boolean>>;
  togglingCloud: boolean;
  onActivateCloud: () => void;
  onDeactivateCloud: () => void;
}

export const RuntimeCloudSection: React.FC<RuntimeCloudSectionProps> = ({
  isCloudRequested,
  cloudStrategy,
  setCloudStrategy,
  cloudEndpointsText,
  setCloudEndpointsText,
  cloudComposeProfile,
  setCloudComposeProfile,
  cloudApiKeyRef,
  setCloudApiKeyRef,
  fallbackToLocal,
  setFallbackToLocal,
  stopContainersOnDeactivate,
  setStopContainersOnDeactivate,
  togglingCloud,
  onActivateCloud,
  onDeactivateCloud,
}) => (
  <section className="p-5 bg-[#101117] border border-[#232736] rounded-xl space-y-4">
    <div className="flex items-center justify-between border-b border-[#232736] pb-3">
      <div className="flex items-center gap-2">
        <Cloud className="w-4 h-4 text-cyan-400" />
        <h2 className="font-tech text-sm font-black uppercase tracking-wider text-white">
          Modo Nube (Gateway Orchestrator)
        </h2>
      </div>
      <span className={`text-[11px] font-bold ${isCloudRequested ? 'text-cyan-400' : 'text-gray-500'}`}>
        {isCloudRequested ? 'ACTIVADO' : 'LOCAL'}
      </span>
    </div>

    <label className="block space-y-1 text-xs">
      <span className="text-gray-400 font-bold uppercase text-[11px]">Estrategia de Despliegue</span>
      <select
        value={cloudStrategy}
        onChange={(e) => setCloudStrategy(e.target.value as CloudStrategy)}
        className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyan-400 focus:outline-none"
      >
        <option value="remote-cluster">remote-cluster (Endpoints HTTP / Clúster remoto)</option>
        <option value="docker-compose">docker-compose (Orquestación Docker Profiles)</option>
      </select>
    </label>

    {cloudStrategy === 'remote-cluster' ? (
      <label className="block space-y-1 text-xs">
        <span className="text-gray-400 font-bold uppercase text-[11px]">
          Endpoint(s) RELIC Cloud (uno por línea o separados por coma)
        </span>
        <textarea
          rows={3}
          value={cloudEndpointsText}
          onChange={(e) => setCloudEndpointsText(e.target.value)}
          placeholder={'https://relic-node-1.example.com\nhttps://relic-node-2.example.com'}
          className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 placeholder:text-gray-600 focus:border-cyan-400 focus:outline-none font-mono"
        />
      </label>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1 text-xs">
          <span className="text-gray-400 font-bold uppercase text-[11px]">Docker Compose Profile</span>
          <select
            value={cloudComposeProfile}
            onChange={(e) => setCloudComposeProfile(e.target.value as ComposeProfile)}
            className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyan-400 focus:outline-none"
          >
            <option value="cloud-cluster">cloud-cluster (CPU/GPU escalable :8082)</option>
            <option value="microvm-kvm">microvm-kvm (Linux KVM Tier-3 :8082)</option>
            <option value="local-cpu">local-cpu (Contenedor local :8080)</option>
          </select>
        </label>

        <label className="block space-y-1 text-xs">
          <span className="text-gray-400 font-bold uppercase text-[11px]">Endpoint Healthcheck</span>
          <input
            type="text"
            value={cloudEndpointsText.split(/[\n,]+/)[0] || 'http://127.0.0.1:8082'}
            onChange={(e) => setCloudEndpointsText(e.target.value)}
            className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyan-400 focus:outline-none"
          />
        </label>
      </div>
    )}

    <label className="block space-y-1 text-xs">
      <span className="text-gray-400 font-bold uppercase text-[11px]">Variable de Entorno API Key (apiKeyRef)</span>
      <input
        type="text"
        value={cloudApiKeyRef}
        onChange={(e) => setCloudApiKeyRef(e.target.value)}
        placeholder="RELIC_CLOUD_API_KEY"
        className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 placeholder:text-gray-600 focus:border-cyan-400 focus:outline-none"
      />
    </label>

    <div className="space-y-2">
      <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
        <span className="text-gray-200">Fallback automático a motor Local (127.0.0.1:8080)</span>
        <input
          type="checkbox"
          checked={fallbackToLocal}
          onChange={(e) => setFallbackToLocal(e.target.checked)}
          className="accent-cyan-400 w-4 h-4 cursor-pointer"
        />
      </label>

      {cloudStrategy === 'docker-compose' && (
        <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
          <span className="text-gray-400">Detener contenedores Docker al volver a Local</span>
          <input
            type="checkbox"
            checked={stopContainersOnDeactivate}
            onChange={(e) => setStopContainersOnDeactivate(e.target.checked)}
            className="accent-cyber-red w-4 h-4 cursor-pointer"
          />
        </label>
      )}
    </div>

    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
      <button
        type="button"
        onClick={onActivateCloud}
        disabled={togglingCloud}
        className="flex-1 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-tech text-xs font-black uppercase tracking-wider rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
      >
        <Cloud className="w-4 h-4" />
        <span>{togglingCloud ? 'Procesando...' : isCloudRequested ? 'Actualizar Modo Nube' : 'Activar Modo Nube'}</span>
      </button>

      {isCloudRequested && (
        <button
          type="button"
          onClick={onDeactivateCloud}
          disabled={togglingCloud}
          className="px-4 py-2.5 bg-[#1a1b24] hover:bg-red-950/60 border border-[#2f354a] hover:border-cyber-red text-gray-200 hover:text-white font-tech text-xs font-bold uppercase tracking-wider rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          <CloudOff className="w-4 h-4" />
          <span>Volver a Local</span>
        </button>
      )}
    </div>
  </section>
);
