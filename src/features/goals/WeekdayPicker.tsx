import React from 'react';
import { PERSIAN_WEEKDAY_SHORT, PERSIAN_WEEKDAY_FULL } from './goalsLabels';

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
      className="flex flex-wrap gap-1.5"
      role="group"
      aria-label="روزهای هفته"
      id={`${idPrefix}-picker`}
    >
      {order.map((day) => {
        const active = selected.has(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={active}
            aria-label={PERSIAN_WEEKDAY_FULL[day]}
            title={PERSIAN_WEEKDAY_FULL[day]}
            onClick={() => toggle(day)}
            className={`w-9 h-9 min-w-[36px] min-h-[36px] radius-control text-xs font-bold inline-flex items-center justify-center border transition-colors focus-ring-tactical cursor-pointer whitespace-nowrap ${
              active
                ? 'surface-z2 border-standard text-role-primary'
                : 'surface-z1 border-standard text-role-secondary'
            }`}
          >
            {PERSIAN_WEEKDAY_SHORT[day]}
          </button>
        );
      })}
    </div>
  );
};
