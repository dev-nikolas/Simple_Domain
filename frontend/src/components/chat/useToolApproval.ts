import { useState } from 'react';
import { buildApiUrl } from '../../config/endpoints';
import { ToolApprovalOverride } from './chatMessageBubbleUtils';

export function useToolApproval() {
  const [approvedOverrides, setApprovedOverrides] = useState<Record<string, ToolApprovalOverride>>({});

  const handleApproveTool = async (approvalId: string, approved: boolean) => {
    setApprovedOverrides((prev) => ({ ...prev, [approvalId]: { status: 'running' } }));
    try {
      const res = await fetch(buildApiUrl('/v1/tools/approve'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId, approved }),
      });
      const data = await res.json();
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
      const msg = err instanceof Error ? err.message : 'Error al aprobar comando';
      setApprovedOverrides((prev) => ({ ...prev, [approvalId]: { status: 'error', output: msg } }));
    }
  };

  return { approvedOverrides, handleApproveTool };
}
