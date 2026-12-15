import React from 'react';
import { DIMENSION_CHIP_OPTIONS } from './goalsLabels';
import type { HabitDimensionId } from '../../data/habitBank';

import { OptionButton } from '../../design-system';
export interface DimensionChipsProps {
  value: HabitDimensionId | '' | null;
  onChange: (next: HabitDimensionId | '') => void;
  allowNone?: boolean;
  idPrefix?: string;
}

/** Neutral dimension filter/select chips — no semantic color tokens. */
export const DimensionChips: React.FC<DimensionChipsProps> = ({
  value,
  onChange,
  allowNone = true,
  idPrefix = 'dimension',
}) => {
  const options = allowNone
    ? DIMENSION_CHIP_OPTIONS
    : DIMENSION_CHIP_OPTIONS.filter((o) => o.id !== '');

  return (
    <div
      className="flex flex-wrap gap-2"
      role="radiogroup"
      aria-label="بُعد زندگی"
      id={`${idPrefix}-chips`}
    >
      {options.map((opt) => {
        const active = (value || '') === opt.id;
        return (
          <OptionButton aria-pressed={active}
            key={opt.id || 'none'}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            className="min-h-9 px-3 py-2 text-xs font-bold whitespace-nowrap inline-flex items-center justify-center focus-ring-tactical"
          >
            {opt.labelFa}
          </OptionButton>
        );
      })}
    </div>
  );
};
