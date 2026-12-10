import React from 'react';
import { ArrowRight, Cpu, Lock, ShieldCheck, Terminal, Wrench } from 'lucide-react';
import { HomePageSections } from './HomePageSections';

export interface HomePageProps {
  onLoginClick: () => void;
}

const HERO_SPECS = [
  '4–8 GB RAM',
  '0 External Telemetry',
  'OpenAI-Compatible API',
  'Air-Gapped Ready',
];

const RUNTIME_TRACE = [
  { line: '$ relic-runtime --cartridge mikoshi-7b-q4.relic', tone: 'text-ink-primary' },
  { line: '[C99/AVX2] Tensor arena allocated (4.2 GB)', tone: 'text-ink-secondary' },
  { line: '[BPE]      Hybrid tokenizer ready (3.1 ms)', tone: 'text-info' },
  { line: '[RUST MCP] 14 cognitive tools mounted', tone: 'text-amber-300' },
  { line: '[VERIFY]   Symbolic check: DETERMINISTIC PASS', tone: 'text-emerald-400' },
];

const PREVIEW_METRICS = [
  { label: 'Latency', value: '18 ms', tone: 'text-ink-primary' },
  { label: 'Memory', value: '4.2 GB', tone: 'text-ink-primary' },
  { label: 'Cipher', value: 'AES-256-GCM', tone: 'text-emerald-400' },
];

export const HomePage: React.FC<HomePageProps> = ({
  onLoginClick,
}) => {

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen w-full bg-canvas text-ink-primary font-sans flex flex-col relative overflow-x-hidden">
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[960px] h-[540px] bg-[radial-gradient(ellipse_at_center,rgba(158,42,59,0.18),rgba(13,14,17,0)_72%)]" />
        <div className="absolute bottom-0 right-0 w-[640px] h-[440px] bg-[radial-gradient(ellipse_at_center,rgba(125,32,46,0.10),rgba(13,14,17,0)_70%)]" />
      </div>

      <header className="sticky top-0 z-20 border-b border-white/10 bg-canvas/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src="/relic_mark.svg"
              alt="RELIC-OS"
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="flex items-center gap-2.5">
              <span className="font-semibold text-base tracking-tight text-ink-primary">
                RELIC-OS
              </span>
              <span className="hidden sm:inline-flex items-center text-xs font-medium px-2.5 py-0.5 rounded-full bg-accent-muted/15 border border-accent/30 text-ink-primary/90">
                Simple Domain
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm text-ink-secondary">
            <button
              type="button"
              onClick={() => scrollToSection('architecture')}
              className="hover:text-ink-primary transition-all duration-200"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="hover:text-ink-primary transition-all duration-200"
            >
              Capabilities
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onLoginClick}
              className="px-4 py-2 text-sm font-medium text-ink-primary bg-surface hover:bg-surface-elevated border border-white/10 rounded-full transition-all duration-200"
            >
              Log In
            </button>
            <button
              type="button"
              onClick={onLoginClick}
              className="px-5 py-2 text-sm font-medium bg-accent-muted hover:bg-accent text-white rounded-full transition-all duration-200 inline-flex items-center gap-1.5 shadow-[0_4px_20px_rgba(158,42,59,0.28)]"
            >
              <span>Enter Console</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl mx-auto px-6 py-16 sm:py-20 w-full animate-m3-enter">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-surface border border-white/10 text-xs font-medium text-ink-secondary">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>C99/AVX2 Edge Runtime · Deterministic Symbolic Verification</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold text-ink-primary tracking-tight leading-[1.08]">
              Sovereign AI Runtime.
              <span className="block text-accent-hover">Zero Cloud Lock-In.</span>
            </h1>

            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-xl">
              Run curated{' '}
              <code className="font-mono text-xs text-ink-primary bg-white/5 px-1.5 py-0.5 rounded-md">
                .relic
              </code>{' '}
              models at wire speed on a zero-dependency{' '}
              <span className="text-ink-primary font-medium">C99/C11</span> engine with Hybrid BPE
              tokenization, memory-safe{' '}
              <span className="text-ink-primary font-medium">Rust MCP</span> cognitive tools, and an
              enterprise <span className="text-ink-primary font-medium">.NET + PostgreSQL + Redis</span>{' '}
              control plane.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onLoginClick}
                className="px-6 py-3 bg-accent-muted hover:bg-accent text-white text-sm font-medium rounded-full transition-all duration-200 inline-flex items-center gap-2 shadow-[0_4px_20px_rgba(158,42,59,0.28)]"
              >
                <span>Enter Console</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {HERO_SPECS.map((spec) => (
                <span
                  key={spec}
                  className="px-3.5 py-1.5 rounded-full bg-surface border border-white/10 text-xs text-ink-secondary"
                >
                  {spec}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-surface border border-white/10 p-6 shadow-[0_8px_32px_rgba(0,0,0,0.45)] space-y-5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary font-medium">RELIC Core · Node 01</span>
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Online · 42.8 tok/s
                </span>
              </div>

              <div className="rounded-2xl bg-canvas border border-white/10 p-4 space-y-2 font-mono text-xs leading-relaxed overflow-x-auto">
                <div className="flex items-center gap-2 text-ink-secondary pb-2 border-b border-white/10">
                  <Terminal className="w-3.5 h-3.5 text-accent-hover shrink-0" />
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
                    className="rounded-2xl bg-canvas border border-white/10 px-3.5 py-3"
                  >
                    <div className="text-[11px] text-ink-secondary">{metric.label}</div>
                    <div className={`font-semibold text-sm sm:text-base mt-0.5 ${metric.tone}`}>
                      {metric.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-accent-hover" />
                  C99 / AVX2
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-amber-300" />
                  Rust MCP
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Verified
                </span>
              </div>
            </div>
          </div>
        </section>

        <HomePageSections onLoginClick={onLoginClick} />
      </main>

      <footer className="relative z-10 border-t border-white/10 bg-canvas/90 py-6 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-secondary">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-accent-hover" />
            <span>RELIC-OS · Simple Domain Control Plane</span>
          </div>
          <span>C99/AVX2 · Rust relic_mcp · .NET 8 · PostgreSQL · Redis · AES-256-GCM</span>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
