import React from 'react';
import { Cpu, Shield, Sliders, Zap } from 'lucide-react';
import { KvQuantMode, RelicRuntimeConfig, RuntimeBackend, RuntimeProfile, SandboxTier } from '../services/runtimeApi';

export interface RuntimeLocalSectionProps {
  cfg: RelicRuntimeConfig;
  setCfg: React.Dispatch<React.SetStateAction<RelicRuntimeConfig>>;
  savingEngine: boolean;
  onSave: () => void;
}

export const RuntimeLocalSection: React.FC<RuntimeLocalSectionProps> = ({ cfg, setCfg, savingEngine, onSave }) => (
  <section className="p-5 bg-[#101117] border border-[#232736] rounded-xl space-y-4">
    <div className="flex items-center justify-between border-b border-[#232736] pb-3">
      <div className="flex items-center gap-2">
        <Sliders className="w-4 h-4 text-cyber-red" />
        <h2 className="font-tech text-sm font-black uppercase tracking-wider text-white">Motor RELIC Local</h2>
      </div>
      <span className="text-[11px] text-gray-500">models/runtime.json</span>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="block space-y-1 text-xs">
        <span className="text-gray-400 font-bold uppercase text-[11px]">Perfil de Energía</span>
        <select
          value={cfg.profile}
          onChange={(e) => setCfg((prev) => ({ ...prev, profile: e.target.value as RuntimeProfile }))}
          className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
        >
          <option value="eco">eco (bajo consumo, 0 spin)</option>
          <option value="balanced">balanced (equilibrado)</option>
          <option value="max">max (máximo rendimiento)</option>
        </select>
      </label>

      <label className="block space-y-1 text-xs">
        <span className="text-gray-400 font-bold uppercase text-[11px]">Compute Backend</span>
        <select
          value={cfg.backend}
          onChange={(e) => setCfg((prev) => ({ ...prev, backend: e.target.value as RuntimeBackend }))}
          className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
        >
          <option value="cpu">cpu (AVX2 / AVX-512)</option>
          <option value="vulkan_hybrid">vulkan_hybrid (iGPU + CPU)</option>
        </select>
      </label>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <label className="block space-y-1 text-xs">
        <span className="text-gray-400 font-bold uppercase text-[11px]">KV Quant</span>
        <select
          value={cfg.kv_quant}
          onChange={(e) => setCfg((prev) => ({ ...prev, kv_quant: e.target.value as KvQuantMode }))}
          className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
        >
          <option value="q8_0">q8_0 (estándar)</option>
          <option value="q4_fwht">q4_fwht (FWHT largo ctx)</option>
          <option value="f16">f16 (alta precisión)</option>
        </select>
      </label>

      <label className="block space-y-1 text-xs">
        <span className="text-gray-400 font-bold uppercase text-[11px]">Hilos (0=auto)</span>
        <input
          type="number"
          min={0}
          max={128}
          value={cfg.threads}
          onChange={(e) => setCfg((prev) => ({ ...prev, threads: Math.max(0, Number(e.target.value) || 0) }))}
          className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
        />
      </label>

      <label className="block space-y-1 text-xs">
        <span className="text-gray-400 font-bold uppercase text-[11px]">Speculative K</span>
        <input
          type="number"
          min={1}
          max={8}
          value={cfg.speculative_k}
          onChange={(e) =>
            setCfg((prev) => ({ ...prev, speculative_k: Math.max(1, Math.min(8, Number(e.target.value) || 4)) }))
          }
          className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
        />
      </label>
    </div>

    <div className="space-y-2 pt-1">
      <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
        <span className="text-gray-200 flex items-center gap-2">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          Prefix Cache (Radix KV multi-sesión)
        </span>
        <input
          type="checkbox"
          checked={cfg.prefix_cache_enabled}
          onChange={(e) => setCfg((prev) => ({ ...prev, prefix_cache_enabled: e.target.checked }))}
          className="accent-cyber-red w-4 h-4 cursor-pointer"
        />
      </label>

      <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
        <span className="text-gray-200 flex items-center gap-2">
          <Cpu className="w-3.5 h-3.5 text-cyan-400" />
          SAM-Decoding & Speculative Cascade
        </span>
        <input
          type="checkbox"
          checked={cfg.sam_enabled && cfg.speculative_enabled}
          onChange={(e) =>
            setCfg((prev) => ({
              ...prev,
              sam_enabled: e.target.checked,
              speculative_enabled: e.target.checked,
            }))
          }
          className="accent-cyber-red w-4 h-4 cursor-pointer"
        />
      </label>

      <label className="flex items-center justify-between p-2.5 bg-[#0a0c14] border border-[#1f2333] rounded-lg text-xs cursor-pointer">
        <span className="text-gray-200 flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-emerald-400" />
          Determinismo Estricto (--deterministic-strict)
        </span>
        <input
          type="checkbox"
          checked={cfg.deterministic_strict}
          onChange={(e) => setCfg((prev) => ({ ...prev, deterministic_strict: e.target.checked }))}
          className="accent-cyber-red w-4 h-4 cursor-pointer"
        />
      </label>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
      <label className="block space-y-1 text-xs">
        <span className="text-gray-400 font-bold uppercase text-[11px]">Sandbox Tier</span>
        <select
          value={cfg.sandbox_tier}
          onChange={(e) => setCfg((prev) => ({ ...prev, sandbox_tier: e.target.value as SandboxTier }))}
          className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 focus:border-cyber-red focus:outline-none"
        >
          <option value="off">off (desactivado)</option>
          <option value="syntax">syntax (verificación estática)</option>
          <option value="wasm-t1">wasm-t1 (WAMR ligero)</option>
          <option value="kernel-t2">kernel-t2 (OS Landlock/JobObject)</option>
          <option value="microvm-t3">microvm-t3 (Linux KVM / Nube)</option>
        </select>
      </label>

      <label className="block space-y-1 text-xs">
        <span className="text-gray-400 font-bold uppercase text-[11px]">Python Pack Path (opcional)</span>
        <input
          type="text"
          placeholder="tools/python_pack/python"
          value={cfg.python_pack_path}
          onChange={(e) => setCfg((prev) => ({ ...prev, python_pack_path: e.target.value }))}
          className="w-full bg-[#050508] border border-[#232736] rounded-lg px-2.5 py-2 text-gray-100 placeholder:text-gray-600 focus:border-cyber-red focus:outline-none"
        />
      </label>
    </div>

    <button
      type="button"
      onClick={onSave}
      disabled={savingEngine}
      className="w-full py-2.5 bg-cyber-red hover:bg-red-600 text-white font-tech text-xs font-black uppercase tracking-wider rounded-lg transition-colors cursor-pointer disabled:opacity-50"
    >
      {savingEngine ? 'Aplicando configuración...' : 'Guardar y Aplicar al Motor'}
    </button>
  </section>
);
