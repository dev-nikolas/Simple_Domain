// Simple Domain — Clasificador de Origen de Modelos (Local / VPS / Cloud)

const CLOUD_PROVIDER_PREFIXES = [
  { prefix: 'bedrock:', provider: 'aws_bedrock' },
  { prefix: 'aws_bedrock:', provider: 'aws_bedrock' },
  { prefix: 'azure:', provider: 'azure_openai' },
  { prefix: 'azure_openai:', provider: 'azure_openai' },
  { prefix: 'gemini:', provider: 'gemini' },
  { prefix: 'qwen_cloud:', provider: 'qwen' },
  { prefix: 'openai:', provider: 'openai_compatible' },
];

export function detectModelOriginAndProvider(model, { hostModelOrigin = 'local' } = {}) {
  const rawId = typeof model === 'string' ? model : String(model?.id || model?.modelId || model?.slug || '');
  const lower = rawId.toLowerCase();

  if (typeof model === 'object' && model?.origin) {
    const normalized = ['local', 'vps', 'cloud'].includes(model.origin) ? model.origin : 'local';
    const origin = normalized === 'local' && hostModelOrigin === 'vps' ? 'vps' : normalized;
    const defaultProvider = origin === 'vps' ? 'relic_vps' : origin === 'cloud' ? 'openai_compatible' : 'relic_local';
    const provider = (model.provider === 'relic_local' && origin === 'vps')
      ? 'relic_vps'
      : (model.provider || defaultProvider);
    return { origin, provider };
  }

  for (const item of CLOUD_PROVIDER_PREFIXES) {
    if (lower.startsWith(item.prefix)) {
      return { origin: 'cloud', provider: item.provider };
    }
  }

  if (lower.startsWith('vps:') || lower.includes('@vps')) {
    return { origin: 'vps', provider: 'vps_ssh' };
  }

  if (hostModelOrigin === 'vps') {
    return { origin: 'vps', provider: 'relic_vps' };
  }

  return { origin: 'local', provider: 'relic_local' };
}

export function classifyModelOrigin(
  model,
  { networkMode = 'hybrid', cloudAccess = true, hostModelOrigin = 'local', isRemoteWebClient = false } = {}
) {
  const { origin, provider } = detectModelOriginAndProvider(model, { hostModelOrigin });
  const isCloud = origin === 'cloud';
  let blockedReason = null;

  if (isCloud && String(networkMode).toLowerCase() === 'local_only') {
    blockedReason = 'AIRGAPPED_MODE_ACTIVE';
  } else if (isCloud && cloudAccess === false) {
    blockedReason = 'CLOUD_ACCESS_BLOCKED';
  }

  const requirements = {
    hardwareTier: origin === 'local' ? (model?.recommendedTier || 'local_ram') : null,
    requiresNetwork: origin !== 'local',
    requiresCredential: isCloud,
    credentialScope: isCloud ? provider : null,
  };

  const hosting = {
    executedOn: isCloud ? 'external_cloud' : origin === 'vps' ? 'remote_vps' : 'local_host',
    downloadedOnClient: !isCloud && !isRemoteWebClient && origin === 'local',
    installedOnServer: !isCloud && (typeof model === 'object' ? model?.installed !== false : true),
  };

  if (typeof model === 'string') {
    return { id: model, origin, provider, requirements, hosting, blockedReason };
  }

  return {
    ...model,
    origin,
    provider,
    requirements,
    hosting,
    blockedReason,
  };
}
