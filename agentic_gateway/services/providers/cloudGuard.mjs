// Simple Domain — Cloud & Air-Gap Policy Guard

export function assertCloudCallAllowed({ networkMode = 'hybrid', cloudAccess = true } = {}) {
  if (String(networkMode || '').toLowerCase() === 'local_only') {
    return {
      allowed: false,
      status: 403,
      code: 'AIRGAPPED_MODE_ACTIVE',
      error: 'Modo Solo Local (air-gapped) activo: las llamadas a modelos Cloud están bloqueadas.',
    };
  }
  if (cloudAccess === false) {
    return {
      allowed: false,
      status: 403,
      code: 'CLOUD_ACCESS_BLOCKED',
      error: 'Tu cuenta no tiene permiso cloud_access habilitado.',
    };
  }
  return { allowed: true };
}
