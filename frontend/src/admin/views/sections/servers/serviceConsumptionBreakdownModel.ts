import type { LucideIcon } from 'lucide-react';
import {
  ServersOverviewResponse,
  ServiceConsumptionBreakdown as BreakdownData,
  ServiceHealthInfo,
} from '../../../../services/controlPlaneService';
import {
  formatQueueSlots,
  formatTokPerSec,
  formatVram,
  pickFiniteNumber,
} from './serverMetricFormatters';

export interface ServiceConsumptionBreakdownProps {
  breakdown?: BreakdownData;
  services?: ServersOverviewResponse['services'];
}

export interface MetricItem {
  label: string;
  value: string;
}

export interface RuntimeTelemetrySource {
  vramMb?: number | null;
  queueDepth?: number | null;
  slotsBusy?: number | null;
  slotsTotal?: number | null;
  tokPerSec?: number | null;
  tokensPerSec?: number | null;
}

export interface ServiceConsumptionCardData {
  key: string;
  title: string;
  icon: LucideIcon;
  metrics: MetricItem[];
  why: string;
}

export const fmtNum = (val: number | null | undefined, suffix = ''): string =>
  typeof val === 'number' && Number.isFinite(val) ? `${val.toFixed(1)}${suffix}` : '—';

export const fmtInt = (val: number | null | undefined, suffix = ''): string =>
  typeof val === 'number' && Number.isFinite(val) ? `${Math.round(val).toLocaleString()}${suffix}` : '—';

export function appendRuntimeTelemetry(
  metrics: MetricItem[],
  breakdownItem?: RuntimeTelemetrySource,
  serviceInfo?: ServiceHealthInfo,
  includeTokPerSec = true
): void {
  const vramMb = pickFiniteNumber(breakdownItem?.vramMb, serviceInfo?.vramMb);
  const queueDepth = pickFiniteNumber(breakdownItem?.queueDepth, serviceInfo?.queueDepth);
  const slotsBusy = pickFiniteNumber(breakdownItem?.slotsBusy, serviceInfo?.slotsBusy);
  const slotsTotal = pickFiniteNumber(breakdownItem?.slotsTotal, serviceInfo?.slotsTotal);
  const tokPerSec = pickFiniteNumber(
    breakdownItem?.tokPerSec,
    breakdownItem?.tokensPerSec,
    serviceInfo?.tokPerSec
  );

  if (vramMb !== null) metrics.push({ label: 'VRAM', value: formatVram(vramMb) });
  if (queueDepth !== null || slotsBusy !== null || slotsTotal !== null) {
    metrics.push({ label: 'Cola / Slots', value: formatQueueSlots(queueDepth, slotsBusy, slotsTotal) });
  }
  if (includeTokPerSec && tokPerSec !== null) {
    metrics.push({ label: 'tok/s', value: formatTokPerSec(tokPerSec) });
  }
}
