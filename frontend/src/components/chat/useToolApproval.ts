import { useState } from 'react';
import { buildApiUrl } from '../../config/endpoints';
import { getStoredToken } from '../../services/controlPlaneAuth';
import { ToolApprovalOverride } from './chatMessageBubbleUtils';

export function useToolApproval() {
  const [approvedOverrides, setApprovedOverrides] = useState<Record<string, ToolApprovalOverride>>({});

  const handleApproveTool = async (approvalId: string, approved: boolean) => {
    setApprovedOverrides((prev) => ({ ...prev, [approvalId]: { status: 'running' } }));
    try {
      const token = getStoredToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(buildApiUrl('/v1/tools/approve'), {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ approvalId, approved }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = typeof data?.error === 'string' ? data.error : `Error al procesar la aprobación (${res.status}).`;
        setApprovedOverrides((prev) => ({ ...prev, [approvalId]: { status: 'error', output: msg } }));
        return;
      }
      const resolvedStatus = data.status === 'rejected' || data.status === 'error' ? 'error' : 'done';
      setApprovedOverrides((prev) => ({
        ...prev,
        [approvalId]: {
          status: resolvedStatus,
          output: data.stdout || data.output || data.stderr || (data.status === 'rejected' ? 'Operación rechazada por el usuario.' : '(sin salida)'),
          ms: data.durationMs || 0,
        },
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error && err.name === 'TimeoutError'
        ? 'Tiempo de espera agotado al confirmar la operación.'
        : err instanceof Error ? err.message : 'Error al aprobar comando';
      setApprovedOverrides((prev) => ({ ...prev, [approvalId]: { status: 'error', output: msg } }));
    }
  };

  return { approvedOverrides, handleApproveTool };
}
