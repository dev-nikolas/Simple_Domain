import React, { useEffect, useState } from 'react';
import { ArrowRight, Cpu, Lock, ShieldCheck, Terminal, Wrench } from 'lucide-react';
import { RelicLogo } from '../components/layout/RelicLogo';
import { controlPlaneService, DesktopReleaseInfo } from '../services/controlPlaneService';
import { HomePageSections } from './HomePageSections';

export interface HomePageProps {
  onLoginClick: () => void;
  onRegisterClick: () => void;
  onPlansClick?: () => void;
}

const DEFAULT_RELEASE: DesktopReleaseInfo = {
  tag: 'v1.0.0-desktop',
  windowsUrl: '/downloads/RELIC-Desktop-v1.0.0-win64.exe',
  linuxUrl: '/downloads/RELIC-Desktop-v1.0.0-x86_64.AppImage',
};

const HERO_SPECS = [
  '4–8 GB RAM',
  '0 External Telemetry',
  'OpenAI-Compatible API',
  'Air-Gapped Ready',
];

const RUNTIME_TRACE = [
  { line: '$ relic-runtime --cartridge mikoshi-7b-q4.relic', tone: 'text-white' },
  { line: '[C99/AVX2] Tensor arena allocated (4.2 GB)', tone: 'text-gray-400' },
  { line: '[BPE]      Hybrid tokenizer ready (3.1 ms)', tone: 'text-cyan-400' },
  { line: '[RUST MCP] 14 cognitive tools mounted', tone: 'text-amber-400' },
  { line: '[VERIFY]   Symbolic check: DETERMINISTIC PASS', tone: 'text-emerald-400' },
];

const PREVIEW_METRICS = [
  { label: 'LATENCY', value: '18 ms', tone: 'text-white' },
  { label: 'MEMORY', value: '4.2 GB', tone: 'text-white' },
  { label: 'CIPHER', value: 'AES-256-GCM', tone: 'text-emerald-400' },
];

export const HomePage: React.FC<HomePageProps> = ({
  onLoginClick,
  onRegisterClick,
  onPlansClick,
}) => {
  const [release, setRelease] = useState<DesktopReleaseInfo>(DEFAULT_RELEASE);

  useEffect(() => {
    let active = true;
    controlPlaneService
      .getLatestRelease()
      .then((rel) => {
        if (active && rel?.tag) {
          setRelease(rel);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen w-full bg-[#050508] text-gray-200 font-mono flex flex-col relative overflow-x-hidden">
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-30 z-0">
        <div className="absolute -top-48 left-1/4 w-[680px] h-[680px] bg-gradient-to-br from-red-600/20 via-red-950/15 to-transparent rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-[480px] h-[480px] bg-gradient-to-tl from-cyan-500/10 via-transparent to-transparent rounded-full blur-3xl" />
        <div className="w-full h-full cyber-grid-bg opacity-35" />
      </div>

      <header className="sticky top-0 z-20 border-b border-[#232736] bg-[#0B0D14]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <RelicLogo variant="mark" size={32} />
            <div className="flex items-center gap-2.5">
              <span className="font-tech font-bold text-base tracking-[0.14em] text-white uppercase">
                RELIC-OS
              </span>
              <span className="hidden sm:inline-block text-[10px] px-2 py-0.5 rounded bg-red-950/60 border border-red-500/35 text-cyber-red uppercase tracking-wider">
                Simple Domain
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-xs text-gray-400">
            <button
              type="button"
              onClick={() => scrollToSection('architecture')}
              className="hover:text-white transition-colors"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="hover:text-white transition-colors"
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('desktop')}
              className="hover:text-white transition-colors"
            >
              Local Desktop
            </button>
            <button
              type="button"
              onClick={() => (onPlansClick ? onPlansClick() : scrollToSection('plans'))}
              className="hover:text-white transition-colors"
            >
              Plans
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLoginClick}
              className="px-4 py-2 text-xs font-tech font-bold uppercase tracking-wider text-gray-200 hover:text-white bg-[#0B0D14] border border-[#232736] hover:border-gray-500 rounded-lg transition-colors"
            >
              Log In
            </button>
            <button
              type="button"
              onClick={onRegisterClick}
              className="px-4 py-2 text-xs font-tech font-bold uppercase tracking-wider bg-cyber-red hover:bg-red-600 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-[0_0_20px_rgba(255,31,61,0.28)]"
            >
              <span>Enter Console</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl mx-auto px-6 py-16 sm:py-20 w-full">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#0B0D14] border border-[#232736] text-[11px] text-gray-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>C99/AVX2 EDGE RUNTIME · DETERMINISTIC SYMBOLIC VERIFICATION</span>
            </div>

            <h1 className="text-5xl sm:text-6xl font-tech font-bold text-white tracking-tight leading-[1.03]">
              Sovereign AI Runtime.
              <span className="block text-cyber-red">Zero Cloud Lock-In.</span>
            </h1>

            <p className="font-sans text-sm sm:text-base text-gray-400 leading-relaxed max-w-xl">
              Run curated <span className="text-gray-200 font-mono text-xs">.relic</span> models at
              wire speed on a zero-dependency <span className="text-gray-200">C99/C11</span> engine
              with Hybrid BPE tokenization, memory-safe{' '}
              <span className="text-gray-200">Rust MCP</span> cognitive tools, and an enterprise{' '}
              <span className="text-gray-200">.NET + PostgreSQL + Redis</span> control plane.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={onLoginClick}
                className="px-6 py-3 bg-cyber-red hover:bg-red-600 text-white text-xs font-tech font-bold uppercase tracking-widest rounded-lg transition-colors flex items-center gap-2 shadow-[0_0_24px_rgba(255,31,61,0.3)]"
              >
                <span>Enter Console</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onPlansClick ?? onRegisterClick}
                className="px-6 py-3 bg-[#0B0D14] hover:bg-[#141824] text-gray-200 border border-[#232736] hover:border-gray-500 text-xs font-tech font-bold uppercase tracking-widest rounded-lg transition-colors"
              >
                Explore Plans
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2 text-[11px]">
              {HERO_SPECS.map((spec) => (
                <span
                  key={spec}
                  className="px-3 py-1.5 rounded-md bg-[#0B0D14]/90 border border-[#232736] text-gray-400"
                >
                  {spec}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-[#0B0D14]/95 border border-[#232736] p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between text-[11px] tracking-wider">
                <span className="text-gray-500 uppercase">RELIC CORE // NODE-01</span>
                <span className="text-emerald-400 font-semibold">● ONLINE · 42.8 tok/s</span>
              </div>

              <div className="rounded-xl bg-[#050508] border border-[#232736] p-4 space-y-2.5 text-[11px] leading-relaxed overflow-x-auto">
                <div className="flex items-center gap-2 text-gray-500 pb-1 border-b border-[#181B26]">
                  <Terminal className="w-3.5 h-3.5 text-cyber-red shrink-0" />
                  <span>relic-runtime v1.0.0 · AVX2/FMA</span>
                </div>
                {RUNTIME_TRACE.map((item) => (
                  <div key={item.line} className={`${item.tone} whitespace-nowrap`}>
                    {item.line}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                {PREVIEW_METRICS.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-lg bg-[#141824] border border-[#232736] px-3 py-2.5"
                  >
                    <div className="text-[10px] text-gray-500 uppercase">{metric.label}</div>
                    <div className={`font-tech font-bold text-base mt-0.5 ${metric.tone}`}>
                      {metric.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#232736] text-[11px] text-gray-400">
                <span className="flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-cyber-red" />
                  C99 / AVX2
                </span>
                <span className="flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-amber-400" />
                  Rust MCP
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Verified
                </span>
              </div>
            </div>
          </div>
        </section>

        <HomePageSections
          release={release}
          onLoginClick={onLoginClick}
          onRegisterClick={onRegisterClick}
          onPlansClick={onPlansClick}
        />
      </main>

      <footer className="relative z-10 border-t border-[#232736] bg-[#0B0D14]/90 py-5 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-gray-500">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-cyber-red" />
            <span>RELIC-OS · Simple Domain Control Plane</span>
          </div>
          <span>C99/AVX2 · Rust relic_mcp · .NET 8 · PostgreSQL · Redis · AES-256-GCM</span>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
