import React from 'react';
import type { SeasonDay, SeasonDayCounts, SeasonDayState } from '../../../../shared/engine/seasonDays';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';

const STATE_LABEL: Record<SeasonDayState, string> = {
  standard: 'روز استاندارد',
  mastery: 'روز پیشرو',
  incomplete: 'روز ناقص',
  reviewed: 'روز ناقص، مرورشده',
  unlogged: 'ثبت‌نشده',
  open: 'در جریان',
  future: 'هنوز نرسیده',
};

/**
 * «نقشهٔ روزها»: every day of the season as one cell, with the counts as its legend, so each
 * number on the page points at exactly the cells it counts (mastery is a subset of standard and
 * is drawn as a standard cell with a mark; reviewed is a subset of incomplete, the same way).
 */
export function SeasonDayMap({ days, counts, id }: { days: SeasonDay[]; counts: SeasonDayCounts; id?: string }) {
  const n = toPersianDigits;
  const keys: Array<{ state: SeasonDayState; label: string; value: number; sub?: string }> = [
    { state: 'standard', label: 'استاندارد', value: counts.standard },
    { state: 'mastery', label: 'پیشرو', value: counts.mastery },
    { state: 'incomplete', label: 'ناقص', value: counts.incomplete },
    { state: 'unlogged', label: 'ثبت‌نشده', value: counts.unlogged },
  ];
  return (
    <div className="ds-day-map" id={id}>
      <ol className="ds-day-map__grid" aria-label="روزهای این فصل">
        {days.map((d) => (
          <li
            key={d.date}
            role="img"
            className="ds-day-cell"
            data-state={d.state}
            data-today={d.isToday || undefined}
            aria-label={`روز ${n(d.day)}، ${formatPersianDate(d.date, { short: true })}${d.isToday ? '، امروز' : ''}: ${STATE_LABEL[d.state]}`}
            title={`روز ${n(d.day)}: ${STATE_LABEL[d.state]}`}
          />
        ))}
      </ol>
      <dl className="ds-day-map__legend">
        {keys.map((k) => (
          <div key={k.state} className="ds-day-map__key">
            <dt>
              <span className="ds-day-cell" data-state={k.state} aria-hidden="true" />
              {k.label}
            </dt>
            <dd>{n(k.value)}</dd>
          </div>
        ))}
      </dl>
      {counts.reviewed > 0 ? (
        <p className="text-xs text-role-muted leading-relaxed">
          {n(counts.reviewed)} روز ناقص کالبدشکافی‌اش بسته شده است (خانهٔ نقطه‌دار).
        </p>
      ) : null}
    </div>
  );
}
