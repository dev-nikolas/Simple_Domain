export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
}

interface PendingConfirm extends ConfirmDialogOptions {
  resolve: (accepted: boolean) => void;
}

type ConfirmListener = (pending: PendingConfirm | null) => void;

const queue: PendingConfirm[] = [];
let active: PendingConfirm | null = null;
const listeners = new Set<ConfirmListener>();

function notify() {
  for (const listener of listeners) {
    listener(active);
  }
}

function advance() {
  active = queue.shift() ?? null;
  notify();
}

export function subscribeConfirmDialog(listener: ConfirmListener): () => void {
  listeners.add(listener);
  listener(active);
  return () => {
    listeners.delete(listener);
  };
}

export function settleConfirmDialog(accepted: boolean): void {
  const current = active;
  if (!current) return;
  advance();
  current.resolve(accepted);
}

export function confirmDialog(options: string | ConfirmDialogOptions): Promise<boolean> {
  const normalized: ConfirmDialogOptions =
    typeof options === 'string' ? { message: options } : options;

  return new Promise<boolean>((resolve) => {
    const entry: PendingConfirm = { ...normalized, resolve };
    if (!active) {
      active = entry;
      notify();
    } else {
      queue.push(entry);
    }
  });
}
