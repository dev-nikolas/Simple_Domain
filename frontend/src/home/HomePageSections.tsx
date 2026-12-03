import React from 'react';
import {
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
  onPlansClick,
}) => {
  const handleSelectPlan = () => {
    if (onPlansClick) {
      onPlansClick();
    } else {
      onRegisterClick();
    }
  };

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

      <section id="desktop" className="mt-16 sm:mt-20">
        <div className="rounded-2xl p-6 sm:p-8 bg-gradient-to-br from-[#0D1418] via-[#0B0D14] to-[#0B0D14] border border-emerald-500/45 shadow-[0_0_32px_rgba(16,185,129,0.12)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <HardDrive className="w-4 h-4 text-emerald-400" />
              <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-emerald-400">
                RELIC LOCAL DESKTOP · FREE · 100% OFFLINE ({release.tag})
              </span>
            </div>
            <h3 className="font-tech font-bold text-xl sm:text-2xl text-white">
              Run RELIC-OS directly on your workstation with zero telemetry
            </h3>
            <p className="font-sans text-xs sm:text-sm text-gray-300">
              Native C99/AVX2 inference on 4–8 GB RAM laptops. No cloud account or subscription required.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <a
              href={release.windowsUrl}
              download
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-tech font-bold uppercase tracking-wider transition-colors shadow-[0_0_20px_rgba(16,185,129,0.25)]"
            >
              <Monitor className="w-4 h-4" />
              <span>Windows (.exe)</span>
              <Download className="w-3.5 h-3.5" />
            </a>
            <a
              href={release.linuxUrl}
              download
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#141824] hover:bg-[#1C2233] text-gray-100 border border-[#232736] text-xs font-tech font-bold uppercase tracking-wider transition-colors"
            >
              <Terminal className="w-4 h-4 text-emerald-400" />
              <span>Linux (.AppImage)</span>
              <Download className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </section>

      <section id="plans" className="mt-16 sm:mt-20 space-y-7">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-cyber-red">
            SOVEREIGNTY TIERS // PRICING
          </span>
          <h2 className="text-2xl sm:text-3xl font-tech font-bold text-white mt-1.5">
            One engine, three levels of deployment
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="p-6 rounded-2xl bg-[#0B0D14] border border-[#232736] flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-tech font-bold text-lg text-white uppercase tracking-wider">
                  Local Sovereign
                </h3>
                <span className="font-mono font-bold text-base text-white">$0 / forever</span>
              </div>
              <ul className="space-y-2.5 font-sans text-xs text-gray-300">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />100% Offline Desktop runtime</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />Runs on 4–8 GB RAM hardware</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />Zero external telemetry</li>
              </ul>
            </div>
            <a
              href={release.windowsUrl}
              download
              className="w-full py-2.5 rounded-lg bg-[#141824] hover:bg-[#1C2233] text-white border border-[#232736] text-center text-xs font-tech font-bold uppercase tracking-wider transition-colors"
            >
              Download Desktop
            </a>
          </div>

          <div className="p-6 rounded-2xl bg-[#0B0D14] border border-cyber-red/70 shadow-[0_0_28px_rgba(255,31,61,0.12)] flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-tech font-bold text-lg text-white uppercase tracking-wider">
                  Cloud Pro
                </h3>
                <span className="font-mono font-bold text-base text-cyber-red">$19 / mo</span>
              </div>
              <ul className="space-y-2.5 font-sans text-xs text-gray-300">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />500k monthly Cloud tokens</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />Priority curated models</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />Extended Mikoshi memory</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={handleSelectPlan}
              className="w-full py-2.5 rounded-lg bg-cyber-red hover:bg-red-600 text-white text-xs font-tech font-bold uppercase tracking-wider transition-colors"
            >
              Select Cloud Pro
            </button>
          </div>

          <div className="p-6 rounded-2xl bg-[#0B0D14] border border-[#232736] hover:border-gray-600 flex flex-col justify-between gap-6 transition-colors">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-tech font-bold text-lg text-white uppercase tracking-wider">
                  Cloud Enterprise
                </h3>
                <span className="font-mono font-bold text-base text-white">$79 / mo</span>
              </div>
              <ul className="space-y-2.5 font-sans text-xs text-gray-300">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />Unlimited tokens & RBAC</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />Full Rust relic_mcp suite</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />Air-gap & dedicated SLA</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={handleSelectPlan}
              className="w-full py-2.5 rounded-lg bg-[#141824] hover:bg-[#1C2233] text-white border border-[#232736] text-xs font-tech font-bold uppercase tracking-wider transition-colors"
            >
              Select Enterprise
            </button>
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
