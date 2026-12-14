// Simple Domain — Action Guard Service (aprobación humana sobre diff antes de efectos externos)
import { fetchRunLedgerEntry, recordRunLedgerEntry } from './runLedgerService.mjs';

export async function requestOrVerifyActionApproval({
  userId,
  actionType,
  target,
  diffPreview = '',
  rollbackAvailable = false,
  rollbackRef = '',
  approvalId = null,
  fetchImpl = globalThis.fetch,
  controlPlaneUrl = null,
  internalSecret = null,
} = {}) {
  if (approvalId) {
    const entry = await fetchRunLedgerEntry(approvalId, { fetchImpl, controlPlaneUrl, internalSecret });
    if (!entry) {
      return { allowed: false, status: 404, code: 'ACTION_APPROVAL_REQUIRED', error: 'Solicitud de aprobación no encontrada.' };
    }
    if (entry.status === 'approved' || entry.status === 'executed') {
      return { allowed: true, entry };
    }
    if (entry.status === 'rejected') {
      return {
        allowed: false,
        status: 403,
        code: 'ACTION_REJECTED',
        error: entry.rejectionReason || 'Acción rechazada por el operador.',
      };
    }
    return {
      allowed: false,
      status: 202,
      code: 'ACTION_APPROVAL_REQUIRED',
      approvalId: entry.id,
      diffPreview: entry.diffPreview,
      error: 'Aprobación humana pendiente sobre el diff.',
    };
  }

  const created = await recordRunLedgerEntry({
    userId,
    actionType,
    target,
    diffPreview,
    rollbackAvailable,
    rollbackRef,
    fetchImpl,
    controlPlaneUrl,
    internalSecret,
  });

  return {
    allowed: false,
    status: 202,
    code: 'ACTION_APPROVAL_REQUIRED',
    approvalId: created.id,
    diffPreview: created.diffPreview,
    error: 'Aprobación humana requerida antes de aplicar cambios externos.',
  };
}
