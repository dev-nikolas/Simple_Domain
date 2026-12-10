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
    id: '01 · Native Inference Engine',
    title: 'C99/C11 Engine + Hybrid BPE Tokenizer',
    description:
      'Zero-dependency C99/C11 tensor runtime with hand-tuned AVX2/FMA SIMD kernels and a deterministic Hybrid BPE tokenizer. Executes 4–8 GB .relic cartridges locally without Python overhead.',
    tags: ['C99 / AVX2 SIMD', 'Hybrid BPE', '<4ms Tokenize', '.relic Format'],
    accent: 'text-[#cf475a]',
    span: 'lg:col-span-7',
    Icon: Cpu,
  },
  {
    id: '02 · Cognitive Layer',
    title: 'Rust relic_mcp Cognitive Tools',
    description:
      'Memory-safe Rust Model Context Protocol server exposing sandboxed filesystem, shell, AST inspection, and Mikoshi episodic memory cartridges.',
    tags: ['Rust Safe', 'MCP Stdio/SSE', 'Mikoshi Memory'],
    accent: 'text-amber-300',
    span: 'lg:col-span-5',
    Icon: Wrench,
  },
  {
    id: '03 · Control Plane',
    title: '.NET + PostgreSQL + Redis',
    description:
      'High-throughput orchestration plane for multi-tenant RBAC, deterministic token metering, desktop release distribution, and live cluster telemetry.',
    tags: ['.NET 8 API', 'PostgreSQL', 'Redis Cache'],
    accent: 'text-[#8ab4f8]',
    span: 'lg:col-span-5',
    Icon: Database,
  },
  {
    id: '04 · Enterprise Security',
    title: 'BCrypt + AES-256-GCM + Anti-DDoS',
    description:
      'End-to-end cryptographic isolation with BCrypt credential hashing, AES-256-GCM payload & cartridge encryption, adaptive Anti-DDoS edge protection, and air-gapped deployment.',
    tags: ['BCrypt', 'AES-256-GCM', 'Anti-DDoS', 'Air-Gapped'],
    accent: 'text-emerald-400',
    span: 'lg:col-span-7',
    Icon: Shield,
  },
];

const DESKTOP_HIGHLIGHTS = [
  '100% Gratis · Sin suscripción',
  'Hardware real (4–8 GB RAM, AVX2)',
  'Zero cloud lock-in · 100% Offline',
  'Motor C99 + Rust relic_mcp local',
];

const DESKTOP_REQUIREMENTS = [
  { label: 'Memoria RAM', value: '4 GB RAM mínimo · 8 GB recomendado' },
  { label: 'Procesador', value: 'CPU x86_64 AVX2 / 4 núcleos' },
  { label: 'Almacenamiento', value: '3 GB espacio libre' },
];

export const HomePageSections: React.FC<HomePageSectionsProps> = ({
  release,
  onLoginClick,
  onRegisterClick,
}) => {
  return (
    <>
      <section id="architecture" className="mt-20 sm:mt-24 space-y-7">
        <div id="capabilities" className="space-y-2">
          <span className="text-xs font-medium tracking-wide text-[#cf475a]">
            Core Architecture · Infrastructure Stack
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold text-[#e8eaed] tracking-tight">
            Built from the metal up for sovereign inference
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {BENTO_CARDS.map((card) => {
            const Icon = card.Icon;
            return (
              <div
                key={card.id}
                className={`${card.span} p-7 rounded-3xl bg-[#14161c] hover:bg-[#1a1d24] border border-white/10 transition-all duration-200 flex flex-col justify-between gap-6`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-medium ${card.accent}`}>{card.id}</span>
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                  </div>
                  <h3 className="font-semibold text-xl sm:text-2xl text-[#e8eaed] tracking-tight">
                    {card.title}
                  </h3>
                  <p className="text-sm text-[#9aa0a6] leading-relaxed">{card.description}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {card.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 rounded-full bg-[#0d0e11] border border-white/10 text-xs text-[#9aa0a6]"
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

      <section id="desktop" className="mt-16 sm:mt-20">
        <div
          id="plans"
          className="relative overflow-hidden rounded-3xl p-7 sm:p-9 bg-[#14161c] border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.4)] space-y-6"
        >
          <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 bg-[radial-gradient(circle,rgba(158,42,59,0.16),transparent_70%)]" />

          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0d0e11] border border-white/10 text-xs font-medium text-emerald-400">
                <HardDrive className="w-3.5 h-3.5" />
                <span>Desktop Edition · {release.tag}</span>
              </div>
              <h2 className="font-semibold text-2xl sm:text-3xl text-[#e8eaed] tracking-tight">
                Local Sovereign — 100% Gratis · Sin Suscripción
              </h2>
              <p className="text-sm text-[#9aa0a6] leading-relaxed">
                Descarga gratis el runtime nativo C99/AVX2 y ejecútalo directamente en tu propio
                hardware (laptops de 4–8 GB RAM o estaciones de trabajo) con cero telemetría y zero
                cloud lock-in.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <a
                href={release.windowsUrl}
                download
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white text-sm font-medium transition-all duration-200 shadow-[0_4px_20px_rgba(158,42,59,0.28)]"
              >
                <Monitor className="w-4 h-4" />
                <span>Windows (.exe)</span>
                <Download className="w-3.5 h-3.5" />
              </a>
              <a
                href={release.linuxUrl}
                download
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#0d0e11] hover:bg-[#1a1d24] text-[#e8eaed] border border-white/10 text-sm font-medium transition-all duration-200"
              >
                <Terminal className="w-4 h-4 text-[#cf475a]" />
                <span>Linux (.AppImage)</span>
                <Download className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-5 border-t border-white/10">
            {DESKTOP_HIGHLIGHTS.map((item) => (
              <div
                key={item}
                className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#0d0e11] border border-white/10 text-xs text-[#e8eaed]"
              >
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <div className="pt-5 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-medium text-[#e8eaed]">
                Requisitos mínimos verificados
              </span>
              <span className="text-xs text-[#9aa0a6]">Calibrado en runtime C99/AVX2</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {DESKTOP_REQUIREMENTS.map((req) => (
                <div
                  key={req.label}
                  className="px-4 py-3 rounded-2xl bg-[#0d0e11] border border-white/10 flex flex-col gap-1"
                >
                  <span className="text-xs text-[#9aa0a6]">{req.label}</span>
                  <span className="text-sm font-medium text-[#e8eaed]">{req.value}</span>
                </div>
              ))}
            </div>

            <div className="flex items-start gap-3 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-400/20 text-xs text-amber-200/90 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-amber-200">Nota honesta (4 GB RAM):</strong>{' '}
                en equipos con 4 GB de RAM, la ejecución multiagente secuencial y el análisis de
                documentos extensos quedan limitados para preservar la estabilidad del sistema.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-16 sm:mt-20">
        <div className="relative overflow-hidden rounded-3xl p-8 sm:p-10 bg-[#14161c] border border-white/10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 bg-[radial-gradient(circle,rgba(158,42,59,0.16),transparent_70%)]" />

          <div className="relative space-y-1.5">
            <h2 className="font-semibold text-2xl sm:text-3xl text-[#e8eaed] tracking-tight">
              Ready to own your AI stack?
            </h2>
            <p className="text-sm text-[#9aa0a6]">
              Deploy RELIC-OS on-prem, air-gapped, or via the Simple Domain Control Plane.
            </p>
          </div>

          <div className="relative flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLoginClick}
              className="px-6 py-3 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-white text-sm font-medium transition-all duration-200 inline-flex items-center gap-2 shadow-[0_4px_20px_rgba(158,42,59,0.28)]"
            >
              <span>Enter Console</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRegisterClick}
              className="px-6 py-3 rounded-full bg-[#0d0e11] hover:bg-[#1a1d24] text-[#e8eaed] border border-white/10 text-sm font-medium transition-all duration-200"
            >
              Create Account
            </button>
          </div>
        </div>
      </section>
    </>
  );
};
