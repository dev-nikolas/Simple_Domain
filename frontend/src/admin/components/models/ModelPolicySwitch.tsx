/**
 * Simple Domain — Switch compacto para políticas de publicación/recomendación de modelos.
 */

import React from 'react';

interface ModelPolicySwitchProps {
  checked: boolean;
  disabled: boolean;
  label: string;
  title: string;
  activeClass: string;
  trackClass: string;
  icon: React.ReactNode;
  onClick: () => void;
}

export const ModelPolicySwitch: React.FC<ModelPolicySwitchProps> = ({
  checked,
  disabled,
  label,
  title,
  activeClass,
  trackClass,
  icon,
  onClick,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={onClick}
    title={title}
    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-sans transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
      checked ? activeClass : 'bg-surface-elevated border-white/10 text-gray-300 hover:text-white hover:bg-surface-hover'
    }`}
  >
    {icon}
    <span>{label}</span>
    <span
      className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
        checked ? `${trackClass} justify-end` : 'bg-gray-700 justify-start'
      }`}
    >
      <span className="w-3 h-3 rounded-full bg-white" />
    </span>
  </button>
);
