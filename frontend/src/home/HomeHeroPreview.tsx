import React from 'react';
import { Cpu, ShieldCheck, Terminal, Wrench } from 'lucide-react';

export const HERO_SPECS = [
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

export const HomeHeroPreview: React.FC = () => (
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
        <div key={metric.label} className="rounded-2xl bg-canvas border border-white/10 px-3.5 py-3">
          <div className="text-[11px] text-ink-secondary">{metric.label}</div>
          <div className={`font-semibold text-sm sm:text-base mt-0.5 ${metric.tone}`}>{metric.value}</div>
        </div>
      ))}
    </div>

    <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs text-ink-secondary">
      <span className="inline-flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5 text-accent-hover" />C99 / AVX2</span>
      <span className="inline-flex items-center gap-1.5"><Wrench className="w-3.5 h-3.5 text-amber-300" />Rust MCP</span>
      <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />Verified</span>
    </div>
  </div>
);
