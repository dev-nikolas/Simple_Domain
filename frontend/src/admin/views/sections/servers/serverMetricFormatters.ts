export function pickFiniteNumber(...values: Array<number | null | undefined>): number | null {
  for (const val of values) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
  }
  return null;
}

export function formatVram(vramMb: number | null | undefined): string {
  if (typeof vramMb !== 'number' || !Number.isFinite(vramMb)) return '—';
  if (vramMb >= 1024) return `${(vramMb / 1024).toFixed(1)} GB`;
  return `${Math.round(vramMb)} MB`;
}

export function formatQueueSlots(
  queueDepth: number | null | undefined,
  slotsBusy: number | null | undefined,
  slotsTotal: number | null | undefined
): string {
  const hasQueue = typeof queueDepth === 'number' && Number.isFinite(queueDepth);
  const hasBusy = typeof slotsBusy === 'number' && Number.isFinite(slotsBusy);
  const hasTotal = typeof slotsTotal === 'number' && Number.isFinite(slotsTotal);

  if (!hasQueue && !hasBusy && !hasTotal) return '—';

  const parts: string[] = [];
  if (hasQueue) {
    parts.push(`${Math.round(queueDepth)} cola`);
  }
  if (hasBusy || hasTotal) {
    const busyText = hasBusy ? String(Math.round(slotsBusy)) : '0';
    const totalText = hasTotal ? String(Math.round(slotsTotal)) : '?';
    parts.push(`${busyText}/${totalText} slots`);
  }
  return parts.join(' · ');
}

export function formatTokPerSec(tokPerSec: number | null | undefined): string {
  if (typeof tokPerSec !== 'number' || !Number.isFinite(tokPerSec)) return '—';
  return `${tokPerSec.toFixed(1)} tok/s`;
}

export function formatTimestampTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString();
}
