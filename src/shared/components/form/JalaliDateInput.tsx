import React, { forwardRef } from 'react';
import {
  PERSIAN_MONTH_NAMES,
  isoToJalali,
  jalaliToIso,
  jalaliMonthLength,
  getLogicalTodayDate,
} from '../../utils/dateUtils';
import { toPersianDigits } from '../../utils/numberUtils';

/**
 * Jalali date picker (T5, owner decision 13): three native selects — day, month, year —
 * read right-to-left as «۲۲ آذر ۱۴۰۵». Value in and out stays ISO YYYY-MM-DD, so storage,
 * validation and the server are unchanged. Native selects keep keyboard, screen-reader and
 * mobile wheel behaviour for free.
 *
 * `min`/`max` (ISO) clamp the result; a day past the month's end snaps to its last day.
 */
export interface JalaliDateInputProps {
  /** Applied to the day select so an outer <label htmlFor> and focus() land on the control. */
  id: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}

const selectClass =
  'surface-z2 border radius-component p-2.5 text-xs sm:text-sm text-role-primary focus-ring-neutral focus:outline-none transition-colors disabled:opacity-60 min-h-[44px]';

export const JalaliDateInput = forwardRef<HTMLSelectElement, JalaliDateInputProps>(function JalaliDateInput(
  { id, value, onChange, min, max, disabled, invalid, describedBy, className = '' },
  dayRef
) {
  const iso = value || getLogicalTodayDate();
  const [jy, jm, jd] = isoToJalali(iso);

  const [minY] = min ? isoToJalali(min) : [jy - 1];
  const [maxY] = max ? isoToJalali(max) : [jy + 1];
  const years: number[] = [];
  for (let y = Math.min(minY, jy); y <= Math.max(maxY, jy); y++) years.push(y);

  const emit = (y: number, m: number, d: number) => {
    const day = Math.min(d, jalaliMonthLength(y, m));
    let next = jalaliToIso(y, m, day);
    if (min && next < min) next = min;
    if (max && next > max) next = max;
    onChange(next);
  };

  const days = Array.from({ length: jalaliMonthLength(jy, jm) }, (_, i) => i + 1);
  const border = invalid ? 'border-alert' : 'border-standard';

  return (
    <div className={`flex items-stretch gap-1.5 ${className}`} dir="rtl" role="group" aria-describedby={describedBy}>
      <select
        ref={dayRef}
        id={id}
        aria-label="روز"
        aria-invalid={invalid || undefined}
        value={jd}
        disabled={disabled}
        onChange={(e) => emit(jy, jm, Number(e.target.value))}
        className={`${selectClass} ${border} w-[4.5rem]`}
      >
        {days.map((d) => (
          <option key={d} value={d}>
            {toPersianDigits(d)}
          </option>
        ))}
      </select>
      <select
        aria-label="ماه"
        value={jm}
        disabled={disabled}
        onChange={(e) => emit(jy, Number(e.target.value), jd)}
        className={`${selectClass} ${border} flex-1 min-w-0`}
      >
        {PERSIAN_MONTH_NAMES.map((name, i) => (
          <option key={name} value={i + 1}>
            {name}
          </option>
        ))}
      </select>
      <select
        aria-label="سال"
        value={jy}
        disabled={disabled}
        onChange={(e) => emit(Number(e.target.value), jm, jd)}
        className={`${selectClass} ${border} w-[5.5rem]`}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {toPersianDigits(y)}
          </option>
        ))}
      </select>
    </div>
  );
});
