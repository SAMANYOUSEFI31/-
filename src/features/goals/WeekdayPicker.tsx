import React from 'react';
import { PERSIAN_WEEKDAY_SHORT, PERSIAN_WEEKDAY_FULL } from './goalsLabels';

import { OptionButton } from '../../design-system';
export interface WeekdayPickerProps {
  value: number[];
  onChange: (days: number[]) => void;
  idPrefix?: string;
}

/** Toggle JS getDay() 0–6 weekdays with Persian labels (D3). */
export const WeekdayPicker: React.FC<WeekdayPickerProps> = ({
  value,
  onChange,
  idPrefix = 'weekday',
}) => {
  const selected = new Set(value.length ? value : [0, 1, 2, 3, 4, 5, 6]);

  const toggle = (day: number) => {
    const next = new Set(selected);
    if (next.has(day)) {
      if (next.size <= 1) return; // keep at least one day
      next.delete(day);
    } else {
      next.add(day);
    }
    onChange(Array.from(next).sort((a, b) => a - b));
  };

  // Display order: شنبه → جمعه (Persian week start Saturday = 6)
  const order = [6, 0, 1, 2, 3, 4, 5];

  return (
    <div
      className="flex flex-wrap gap-2"
      role="group"
      aria-label="روزهای هفته"
      id={`${idPrefix}-picker`}
    >
      {order.map((day) => {
        const active = selected.has(day);
        return (
          <OptionButton
            key={day}
            type="button"
            aria-pressed={active}
            aria-label={PERSIAN_WEEKDAY_FULL[day]}
            title={PERSIAN_WEEKDAY_FULL[day]}
            onClick={() => toggle(day)}
            className="w-11 h-11 min-w-11 min-h-11 text-xs font-bold inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
          >
            {PERSIAN_WEEKDAY_SHORT[day]}
          </OptionButton>
        );
      })}
    </div>
  );
};
