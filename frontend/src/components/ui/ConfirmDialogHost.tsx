import React, { useEffect, useState } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';
import {
  settleConfirmDialog,
  subscribeConfirmDialog,
  type ConfirmDialogOptions,
} from './confirmDialog';

export const ConfirmDialogHost: React.FC = () => {
  const [request, setRequest] = useState<ConfirmDialogOptions | null>(null);

  useEffect(() => subscribeConfirmDialog((pending) => setRequest(pending)), []);

  const title = request?.title || 'Confirmar acción';
  const confirmLabel = request?.confirmLabel || 'Confirmar';
  const cancelLabel = request?.cancelLabel || 'Cancelar';
  const isDanger = request?.tone === 'danger';

  return (
    <Dialog
      open={Boolean(request)}
      onClose={() => settleConfirmDialog(false)}
      title={title}
      size="sm"
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            data-testid="confirm-dialog-cancel"
            onClick={() => settleConfirmDialog(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={isDanger ? 'danger' : 'primary'}
            size="sm"
            data-testid="confirm-dialog-accept"
            onClick={() => settleConfirmDialog(true)}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="whitespace-pre-line text-sm text-relic-text">{request?.message}</p>
    </Dialog>
  );
};
