import React, { forwardRef } from 'react';
import {
  PERSIAN_MONTH_NAMES,
  isoToJalali,
  jalaliToIso,
  jalaliMonthLength,
} from '../../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../utils/logicalDayLock';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';

import { SelectField } from '../../../design-system';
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

export const JalaliDateInput = forwardRef<HTMLSelectElement, JalaliDateInputProps>(function JalaliDateInput(
  { id, value, onChange, min, max, disabled, invalid, describedBy, className = '' },
  dayRef
) {
  const iso = value || openLogicalTodayDate();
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

  return (
    <div className={`flex items-stretch gap-2 ${className}`} dir="rtl" role="group" aria-describedby={describedBy}>
      <SelectField
        ref={dayRef}
        id={id}
        aria-label="روز"
        aria-invalid={invalid || undefined}
        value={jd}
        disabled={disabled}
        onChange={(e) => emit(jy, jm, Number(e.target.value))}
        className={`w-18`}
      >
        {days.map((d) => (
          <option key={d} value={d}>
            {toPersianDigits(d)}
          </option>
        ))}
      </SelectField>
      <SelectField
        aria-label="ماه"
        aria-invalid={invalid || undefined}
        value={jm}
        disabled={disabled}
        onChange={(e) => emit(jy, Number(e.target.value), jd)}
        className={`flex-1 min-w-0`}
      >
        {PERSIAN_MONTH_NAMES.map((name, i) => (
          <option key={name} value={i + 1}>
            {name}
          </option>
        ))}
      </SelectField>
      <SelectField
        aria-label="سال"
        aria-invalid={invalid || undefined}
        value={jy}
        disabled={disabled}
        onChange={(e) => emit(Number(e.target.value), jm, jd)}
        className={`w-22`}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {toPersianDigits(y)}
          </option>
        ))}
      </SelectField>
    </div>
  );
});
