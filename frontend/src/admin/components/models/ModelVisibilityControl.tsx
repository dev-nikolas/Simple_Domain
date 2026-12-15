import React from 'react';
import { SegmentedControl, SegmentedOption } from '../../../components/ui';

export type ModelVisibilityState = 'admin_only' | 'visible' | 'recommended';

interface ModelVisibilityControlProps {
  isPublished: boolean;
  isRecommended: boolean;
  busy: boolean;
  onTogglePublish: () => void;
  onToggleRecommend: () => void;
}

const VISIBILITY_OPTIONS: SegmentedOption<ModelVisibilityState>[] = [
  { value: 'admin_only', label: 'Solo admins' },
  { value: 'visible', label: 'Visible' },
  { value: 'recommended', label: 'Recomendado' },
];

export const ModelVisibilityControl: React.FC<ModelVisibilityControlProps> = ({
  isPublished,
  isRecommended,
  busy,
  onTogglePublish,
  onToggleRecommend,
}) => {
  const current: ModelVisibilityState = !isPublished
    ? 'admin_only'
    : isRecommended
      ? 'recommended'
      : 'visible';

  const handleSelect = (next: ModelVisibilityState) => {
    if (busy || next === current) return;
    if (next === 'admin_only') {
      if (isRecommended) onToggleRecommend();
      if (isPublished) onTogglePublish();
      return;
    }
    if (next === 'visible') {
      if (!isPublished) onTogglePublish();
      else if (isRecommended) onToggleRecommend();
      return;
    }
    if (next === 'recommended') {
      if (!isPublished) onTogglePublish();
      if (!isRecommended) onToggleRecommend();
    }
  };

  return (
    <SegmentedControl
      ariaLabel="Visibilidad del modelo"
      options={VISIBILITY_OPTIONS}
      value={current}
      onChange={handleSelect}
      disabled={busy}
      equalWidth={false}
    />
  );
};
