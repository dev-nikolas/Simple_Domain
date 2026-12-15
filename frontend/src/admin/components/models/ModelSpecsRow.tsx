import React from 'react';

interface ModelSpecsRowProps {
  requiredRamGB: number;
  speedLabel: string;
  speedWarning?: string | null;
  idealFor: string;
  extraNote?: string | null;
  title?: string;
}

/**
 * Bloque compartido de metadatos técnicos para tarjetas de Instalados y Catálogo.
 * Mantiene los mismos campos y tipografía (mono solo para datos técnicos).
 */
export const ModelSpecsRow: React.FC<ModelSpecsRowProps> = ({
  requiredRamGB,
  speedLabel,
  speedWarning,
  idealFor,
  extraNote,
  title,
}) => (
  <div
    className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-relic-muted"
    title={title}
  >
    <span className="font-mono tabular-nums text-relic-text">~{requiredRamGB} GB RAM</span>
    <span aria-hidden="true">·</span>
    <span
      className={`font-mono tabular-nums ${speedWarning ? 'text-relic-warn' : 'text-relic-muted'}`}
      title={speedWarning || undefined}
    >
      {speedLabel}
    </span>
    <span aria-hidden="true">·</span>
    <span>{idealFor}</span>
    {extraNote && (
      <>
        <span aria-hidden="true">·</span>
        <span>{extraNote}</span>
      </>
    )}
  </div>
);
