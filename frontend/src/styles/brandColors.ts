/**
 * Colores oficiales de marcas de terceros para logos de familia de modelos.
 * Única excepción permitida de valores hex fuera de src/styles/tokens.css.
 */
export const MODEL_BRAND_COLORS = {
  qwen: {
    hexBg: '#181B24',
    hexInnerBg: '#0D0E11',
    strokePrimary: '#E8EAED',
    strokeSecondary: '#C8CDD5',
  },
  llama: {
    borderRgba: 'rgba(96, 165, 250, 0.35)',
    fill: '#60A5FA',
  },
  deepseek: {
    borderRgba: 'rgba(96, 165, 250, 0.35)',
    fill: '#60A5FA',
  },
  mistral: {
    borderRgba: 'rgba(251, 146, 60, 0.35)',
    fill: '#FB923C',
  },
  gemma: {
    borderRgba: 'rgba(142, 117, 178, 0.40)',
    fill: '#FBBF24',
  },
  phi: {
    strokeOuter: '#34D399',
    strokeInner: '#6EE7B7',
  },
  claude: {
    borderRgba: 'rgba(217, 119, 87, 0.40)',
    fill: '#D97757',
  },
  openai: {
    stroke: '#34D399',
  },
} as const;
