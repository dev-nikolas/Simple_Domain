import React from 'react';

export type ModelFamily =
  | 'qwen'
  | 'llama'
  | 'deepseek'
  | 'gemma'
  | 'mistral'
  | 'phi'
  | 'claude'
  | 'openai'
  | 'relic';

interface ModelFamilyLogoProps {
  modelIdOrName: string;
  size?: number;
  className?: string;
}

export function detectModelFamily(modelIdOrName: string): ModelFamily {
  const s = String(modelIdOrName || '').toLowerCase();
  if (s.includes('qwen')) return 'qwen';
  if (s.includes('llama') || s.includes('ollama') || s.includes('meta')) return 'llama';
  if (s.includes('deepseek')) return 'deepseek';
  if (s.includes('gemma') || s.includes('gemini') || s.includes('google')) return 'gemma';
  if (s.includes('mistral') || s.includes('mixtral') || s.includes('codestral')) return 'mistral';
  if (s.includes('phi-') || s.includes('phi3') || s.includes('phi4') || s.includes('microsoft')) return 'phi';
  if (s.includes('claude') || s.includes('anthropic')) return 'claude';
  if (s.includes('gpt') || s.includes('openai') || s.includes('o1') || s.includes('o3')) return 'openai';
  return 'relic';
}

const FAMILY_META: Record<ModelFamily, { label: string; imgSrc?: string; bg: string; border: string }> = {
  qwen: { label: 'Qwen', bg: 'bg-canvas', border: 'border-white/15' },
  llama: { label: 'Llama', imgSrc: '/models/llama.png', bg: 'bg-canvas', border: 'border-white/15' },
  deepseek: { label: 'DeepSeek', imgSrc: '/models/deepseek.png', bg: 'bg-canvas', border: 'border-[#60a5fa]/35' },
  mistral: { label: 'Mistral AI', imgSrc: '/models/mistral.png', bg: 'bg-canvas', border: 'border-[#fb923c]/35' },
  gemma: { label: 'Google Gemma', bg: 'bg-canvas', border: 'border-[#fbbf24]/35' },
  phi: { label: 'Microsoft Phi', bg: 'bg-canvas', border: 'border-success/35' },
  claude: { label: 'Anthropic', bg: 'bg-canvas', border: 'border-[#d97757]/35' },
  openai: { label: 'OpenAI', bg: 'bg-canvas', border: 'border-emerald-400/35' },
  relic: { label: 'RELIC', imgSrc: '/relic_mark.svg', bg: 'bg-canvas', border: 'border-accent/40' },
};

function renderFallbackSvg(family: ModelFamily, px: number): React.ReactNode {
  switch (family) {
    case 'qwen':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 3L27 9.4V22.6L16 29L5 22.6V9.4L16 3Z" fill="#181b24" stroke="#e8eaed" strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M16 9.5L21.5 12.7V19.3L16 22.5L10.5 19.3V12.7L16 9.5Z" fill="#0d0e11" stroke="#c8cdd5" strokeWidth="1.7" />
          <path d="M18.5 18.5L24 24" stroke="#e8eaed" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'gemma':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 4L19.5 12.5L28 16L19.5 19.5L16 28L12.5 19.5L4 16L12.5 12.5L16 4Z" fill="#fbbf24" fillOpacity="0.25" stroke="#fbbf24" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'phi':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="8" stroke="#34d399" strokeWidth="2.2" />
          <path d="M16 4V28" stroke="#6ee7b7" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'claude':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 5L25 27H20.5L18.4 21.5H13.6L11.5 27H7L16 5ZM14.8 18H17.2L16 14.3L14.8 18Z" fill="#d97757" />
        </svg>
      );
    default:
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="9.5" stroke="#34d399" strokeWidth="2.2" strokeDasharray="6 3" />
          <circle cx="16" cy="16" r="3.5" fill="#34d399" />
        </svg>
      );
  }
}

export const ModelFamilyLogo: React.FC<ModelFamilyLogoProps> = ({
  modelIdOrName,
  size = 40,
  className = '',
}) => {
  const family = detectModelFamily(modelIdOrName);
  const meta = FAMILY_META[family];
  const innerPx = Math.max(18, Math.round(size * 0.72));

  return (
    <div
      title={meta.label}
      style={{ width: size, height: size }}
      className={`rounded-2xl border flex items-center justify-center shrink-0 overflow-hidden p-1.5 ${meta.bg} ${meta.border} ${className}`}
    >
      {meta.imgSrc ? (
        <img
          src={meta.imgSrc}
          alt={meta.label}
          width={innerPx}
          height={innerPx}
          className="w-full h-full object-contain"
          loading="lazy"
        />
      ) : (
        renderFallbackSvg(family, innerPx)
      )}
    </div>
  );
};

export default ModelFamilyLogo;
