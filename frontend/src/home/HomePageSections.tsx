import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Cpu,
  Database,
  Download,
  HardDrive,
  Monitor,
  Shield,
  Terminal,
  Wrench,
} from 'lucide-react';
import { DesktopReleaseInfo } from '../services/controlPlaneService';

interface HomePageSectionsProps {
  release: DesktopReleaseInfo;
  onLoginClick: () => void;
  onRegisterClick: () => void;
  onPlansClick?: () => void;
}

const BENTO_CARDS = [
  {
    id: '01 // NATIVE INFERENCE ENGINE',
    title: 'C99/C11 Engine + Hybrid BPE Tokenizer',
    description:
      'Zero-dependency C99/C11 tensor runtime with hand-tuned AVX2/FMA SIMD kernels and a deterministic Hybrid BPE tokenizer. Executes 4–8 GB .relic cartridges locally without Python overhead.',
    tags: ['C99 / AVX2 SIMD', 'Hybrid BPE', '<4ms Tokenize', '.relic Format'],
    accent: 'text-cyber-red',
    borderHover: 'hover:border-red-500/40',
    span: 'lg:col-span-7',
    Icon: Cpu,
  },
  {
    id: '02 // COGNITIVE LAYER',
    title: 'Rust relic_mcp Cognitive Tools',
    description:
      'Memory-safe Rust Model Context Protocol server exposing sandboxed filesystem, shell, AST inspection, and Mikoshi episodic memory cartridges.',
    tags: ['Rust Safe', 'MCP Stdio/SSE', 'Mikoshi Memory'],
    accent: 'text-amber-400',
    borderHover: 'hover:border-amber-500/40',
    span: 'lg:col-span-5',
    Icon: Wrench,
  },
  {
    id: '03 // CONTROL PLANE',
    title: '.NET + PostgreSQL + Redis',
    description:
      'High-throughput orchestration plane for multi-tenant RBAC, deterministic token metering, desktop release distribution, and live cluster telemetry.',
    tags: ['.NET 8 API', 'PostgreSQL', 'Redis Cache'],
    accent: 'text-cyan-400',
    borderHover: 'hover:border-cyan-500/40',
    span: 'lg:col-span-5',
    Icon: Database,
  },
  {
    id: '04 // ENTERPRISE SECURITY',
    title: 'BCrypt + AES-256-GCM + Anti-DDoS',
    description:
      'End-to-end cryptographic isolation with BCrypt credential hashing, AES-256-GCM payload & cartridge encryption, adaptive Anti-DDoS edge protection, and air-gapped deployment.',
    tags: ['BCrypt', 'AES-256-GCM', 'Anti-DDoS', 'Air-Gapped'],
    accent: 'text-emerald-400',
    borderHover: 'hover:border-emerald-500/40',
    span: 'lg:col-span-7',
    Icon: Shield,
  },
];

export const HomePageSections: React.FC<HomePageSectionsProps> = ({
  release,
  onLoginClick,
  onRegisterClick,
}) => {
  return (
    <>
      <section id="architecture" className="mt-20 sm:mt-24 space-y-7">
        <div id="capabilities">
          <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-cyber-red">
            CORE ARCHITECTURE // INFRASTRUCTURE STACK
          </span>
          <h2 className="text-2xl sm:text-3xl font-tech font-bold text-white mt-1.5">
            Built from the metal up for sovereign inference
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {BENTO_CARDS.map((card) => {
            const Icon = card.Icon;
            return (
              <div
                key={card.id}
                className={`${card.span} p-7 rounded-2xl bg-[#0B0D14]/95 border border-[#232736] ${card.borderHover} transition-colors flex flex-col justify-between gap-5`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className={`text-[11px] font-mono tracking-[0.14em] ${card.accent}`}>
                      {card.id}
                    </span>
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                  </div>
                  <h3 className="font-tech font-bold text-xl sm:text-2xl text-white">
                    {card.title}
                  </h3>
                  <p className="font-sans text-xs sm:text-sm text-gray-400 leading-relaxed">
                    {card.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {card.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-md bg-[#141824] border border-[#232736] text-[11px] text-gray-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section id="desktop" className="mt-16 sm:mt-20 space-y-6">
        <div id="plans" className="rounded-2xl p-7 sm:p-9 bg-gradient-to-br from-[#0D1418] via-[#0B0D14] to-[#0B0D14] border border-emerald-500/45 shadow-[0_0_32px_rgba(16,185,129,0.12)] space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <HardDrive className="w-4 h-4 text-emerald-400" />
                <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-emerald-400">
                  DESKTOP EDITION SHOWCASE · {release.tag}
                </span>
              </div>
              <h2 className="font-tech font-bold text-2xl sm:text-3xl text-white">
                Local Sovereign — 100% Gratis · Sin Suscripción
              </h2>
              <p className="font-sans text-xs sm:text-sm text-gray-300 leading-relaxed">
                Descarga gratis el runtime nativo C99/AVX2 y ejecútalo directamente en tu propio hardware
                (laptops de 4–8 GB RAM o estaciones de trabajo) con cero telemetría y zero cloud lock-in.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <a
                href={release.windowsUrl}
                download
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-tech font-bold uppercase tracking-wider transition-colors shadow-[0_0_20px_rgba(16,185,129,0.25)]"
              >
                <Monitor className="w-4 h-4" />
                <span>Windows (.exe)</span>
                <Download className="w-3.5 h-3.5" />
              </a>
              <a
                href={release.linuxUrl}
                download
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#141824] hover:bg-[#1C2233] text-gray-100 border border-[#232736] text-xs font-tech font-bold uppercase tracking-wider transition-colors"
              >
                <Terminal className="w-4 h-4 text-emerald-400" />
                <span>Linux (.AppImage)</span>
                <Download className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#232736]/80">
            {[
              '100% Gratis · Sin suscripción',
              'Hardware real (4–8 GB RAM, AVX2)',
              'Zero cloud lock-in · 100% Offline',
              'Motor C99 + Rust relic_mcp local',
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#050508]/70 border border-[#232736] font-sans text-xs text-gray-200"
              >
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[#232736]/80 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-emerald-400">
                REQUISITOS MÍNIMOS VERIFICADOS
              </span>
              <span className="text-[11px] font-mono text-gray-400">
                Calibrado en runtime C99/AVX2
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { label: 'Memoria RAM', value: '4 GB RAM mínimo · 8 GB recomendado' },
                { label: 'Procesador', value: 'CPU x86_64 AVX2 / 4 núcleos' },
                { label: 'Almacenamiento', value: '3 GB espacio libre' },
              ].map((req) => (
                <div
                  key={req.label}
                  className="px-3.5 py-2.5 rounded-lg bg-[#050508]/80 border border-[#232736] flex flex-col gap-0.5"
                >
                  <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">
                    {req.label}
                  </span>
                  <span className="font-sans text-xs font-medium text-gray-100">
                    {req.value}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-amber-950/20 border border-amber-500/30 font-sans text-xs text-amber-200/90 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-amber-300">Nota honesta (4 GB RAM):</strong>{' '}
                en equipos con 4 GB de RAM, la ejecución multiagente secuencial y el análisis de
                documentos extensos quedan limitados para preservar la estabilidad del sistema.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-16 sm:mt-20">
        <div className="rounded-2xl p-8 sm:p-10 bg-[#141824] border border-cyber-red/45 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="font-tech font-bold text-2xl sm:text-3xl text-white">
              Ready to own your AI stack?
            </h2>
            <p className="font-sans text-xs sm:text-sm text-gray-400">
              Deploy RELIC-OS on-prem, air-gapped, or via the Simple Domain Control Plane.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLoginClick}
              className="px-5 py-3 rounded-lg bg-cyber-red hover:bg-red-600 text-white text-xs font-tech font-bold uppercase tracking-wider transition-colors flex items-center gap-2"
            >
              <span>Enter Console</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRegisterClick}
              className="px-5 py-3 rounded-lg bg-[#0B0D14] hover:bg-[#101420] text-gray-200 border border-[#232736] text-xs font-tech font-bold uppercase tracking-wider transition-colors"
            >
              Create Account
            </button>
          </div>
        </div>
      </section>
    </>
  );
};
