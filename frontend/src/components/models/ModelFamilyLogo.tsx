import React from 'react';
import { MODEL_BRAND_COLORS } from '../../styles/brandColors';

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
  /** Inner padding in px. Use 0 for compact contexts (top bar). */
  padding?: number;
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

const FAMILY_META: Record<ModelFamily, { label: string; imgSrc?: string; borderColor?: string }> = {
  qwen: { label: 'Qwen' },
  llama: { label: 'Llama', borderColor: MODEL_BRAND_COLORS.llama.borderRgba },
  deepseek: { label: 'DeepSeek', borderColor: MODEL_BRAND_COLORS.deepseek.borderRgba },
  mistral: { label: 'Mistral AI', borderColor: MODEL_BRAND_COLORS.mistral.borderRgba },
  gemma: { label: 'Google Gemma', borderColor: MODEL_BRAND_COLORS.gemma.borderRgba },
  phi: { label: 'Microsoft Phi' },
  claude: { label: 'Anthropic Claude', borderColor: MODEL_BRAND_COLORS.claude.borderRgba },
  openai: { label: 'OpenAI' },
  relic: { label: 'RELIC', imgSrc: '/relic_mark.svg' },
};

function renderFallbackSvg(family: ModelFamily, px: number): React.ReactNode {
  switch (family) {
    case 'qwen':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 3L27 9.4V22.6L16 29L5 22.6V9.4L16 3Z" fill={MODEL_BRAND_COLORS.qwen.hexBg} stroke={MODEL_BRAND_COLORS.qwen.strokePrimary} strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M16 9.5L21.5 12.7V19.3L16 22.5L10.5 19.3V12.7L16 9.5Z" fill={MODEL_BRAND_COLORS.qwen.hexInnerBg} stroke={MODEL_BRAND_COLORS.qwen.strokeSecondary} strokeWidth="1.7" />
          <path d="M18.5 18.5L24 24" stroke={MODEL_BRAND_COLORS.qwen.strokePrimary} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'llama':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 20C5 13 8.5 9 12 9C14.8 9 16 11.8 16 16C16 20.2 17.2 23 20 23C23.5 23 27 19 27 12C27 9 25 9 23.5 9C20.5 9 18.2 12.2 16 16C13.8 19.8 11.5 23 8.5 23C6.5 23 5 21.8 5 20Z" stroke={MODEL_BRAND_COLORS.llama.fill} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'deepseek':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 18C7 11.5 13 9 19.5 11C23 12 25.5 14.5 27 18C23.5 21 19 23 14 22.5C9.5 22 6.8 20.5 5 18Z" fill={MODEL_BRAND_COLORS.deepseek.fill} fillOpacity="0.2" stroke={MODEL_BRAND_COLORS.deepseek.fill} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="20.5" cy="15.5" r="1.5" fill={MODEL_BRAND_COLORS.deepseek.fill} />
        </svg>
      );
    case 'mistral':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="6" y="7" width="4" height="4" fill={MODEL_BRAND_COLORS.mistral.fill} />
          <rect x="22" y="7" width="4" height="4" fill={MODEL_BRAND_COLORS.mistral.fill} />
          <rect x="6" y="11" width="8" height="4" fill={MODEL_BRAND_COLORS.mistral.fill} />
          <rect x="18" y="11" width="8" height="4" fill={MODEL_BRAND_COLORS.mistral.fill} />
          <rect x="6" y="15" width="20" height="4" fill={MODEL_BRAND_COLORS.mistral.fill} />
          <rect x="6" y="19" width="4" height="6" fill={MODEL_BRAND_COLORS.mistral.fill} />
          <rect x="14" y="19" width="4" height="6" fill={MODEL_BRAND_COLORS.mistral.fill} />
          <rect x="22" y="19" width="4" height="6" fill={MODEL_BRAND_COLORS.mistral.fill} />
        </svg>
      );
    case 'gemma':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 4L19.5 12.5L28 16L19.5 19.5L16 28L12.5 19.5L4 16L12.5 12.5L16 4Z" fill={MODEL_BRAND_COLORS.gemma.fill} fillOpacity="0.25" stroke={MODEL_BRAND_COLORS.gemma.fill} strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'phi':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="8" stroke={MODEL_BRAND_COLORS.phi.strokeOuter} strokeWidth="2.2" />
          <path d="M16 4V28" stroke={MODEL_BRAND_COLORS.phi.strokeInner} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'claude':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 5L25 27H20.5L18.4 21.5H13.6L11.5 27H7L16 5ZM14.8 18H17.2L16 14.3L14.8 18Z" fill={MODEL_BRAND_COLORS.claude.fill} />
        </svg>
      );
    default:
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="9.5" stroke={MODEL_BRAND_COLORS.openai.stroke} strokeWidth="2.2" strokeDasharray="6 3" />
          <circle cx="16" cy="16" r="3.5" fill={MODEL_BRAND_COLORS.openai.stroke} />
        </svg>
      );
  }
}

export const ModelFamilyLogo: React.FC<ModelFamilyLogoProps> = ({
  modelIdOrName,
  size = 40,
  padding = 6,
  className = '',
}) => {
  const family = detectModelFamily(modelIdOrName);
  const meta = FAMILY_META[family];
  const innerPx = Math.max(12, size - padding * 2);
  const [imgFailed, setImgFailed] = React.useState(false);

  return (
    <div
      title={meta.label}
      style={{
        width: size,
        height: size,
        padding,
        borderColor: meta.borderColor || 'var(--border)',
      }}
      className={`rounded-control border bg-transparent flex items-center justify-center shrink-0 overflow-hidden ${className}`}
    >
      {meta.imgSrc && !imgFailed ? (
        <img
          src={meta.imgSrc}
          alt={meta.label}
          width={innerPx}
          height={innerPx}
          style={{ width: innerPx, height: innerPx }}
          className="object-contain"
          decoding="async"
          onError={() => setImgFailed(true)}
        />
      ) : (
        renderFallbackSvg(family, innerPx)
      )}
    </div>
  );
};

export default ModelFamilyLogo;
