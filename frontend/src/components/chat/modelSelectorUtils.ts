import { ModelFamily } from '../models/ModelFamilyLogo';

export const FAMILY_LABELS: Record<ModelFamily, string> = {
  qwen: 'Qwen',
  llama: 'Llama',
  deepseek: 'DeepSeek',
  gemma: 'Gemma',
  mistral: 'Mistral',
  phi: 'Phi',
  claude: 'Claude',
  openai: 'OpenAI',
  relic: 'Otros',
};

export function formatCompactName(name?: string | null): string {
  return String(name ?? '')
    .replace(/\bHuihui\s+Ai\s+Huihui\s+/gi, '')
    .replace(/\bQwen\s+Qwen/gi, 'Qwen')
    .replace(/\s*Instruct\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
