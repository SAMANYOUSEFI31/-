import React from 'react';
import { DIMENSION_CHIP_OPTIONS } from './goalsLabels';
import type { HabitDimensionId } from '../../data/habitBank';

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
          <button
            key={opt.id || 'none'}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            className={`min-h-9 px-3 py-2 radius-control-sm text-xs font-bold whitespace-nowrap inline-flex items-center justify-center border transition-colors focus-ring-tactical cursor-pointer ${
              active
                ? 'surface-z2 border-standard text-role-primary'
                : 'surface-z1 border-standard text-role-secondary hover:text-role-primary'
            }`}
          >
            {opt.labelFa}
          </button>
        );
      })}
    </div>
  );
};
