import React from 'react';
import { Flame } from 'lucide-react';
import { DailyComputed } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';

export interface BattlefieldCoachBannerProps {
  computed: DailyComputed;
  isFuture: boolean;
  isToday: boolean;
}

/** Telemetry strip + coach commentary for the daily hero narrative column. */
export function BattlefieldCoachBanner({
  computed,
  isFuture,
  isToday
}: BattlefieldCoachBannerProps) {
  return (
    <div id="battlefield-hero-narrative-col" className="space-y-3 flex-1 min-w-0">
      <div id="battlefield-telemetry-cluster" className="flex items-center gap-2 flex-wrap">
        <div
          id="battlefield-habits-count-badge"
          className="entity-telemetry-badge font-mono shrink-0 inline-flex items-center gap-1"
        >
          <span id="battlefield-habits-count-current" className="font-bold text-role-primary">
            {toPersianDigits(computed.habitsCount)}
          </span>
          <span id="battlefield-habits-count-separator" className="text-role-muted">
            از
          </span>
          <span id="battlefield-habits-count-total" className="font-bold text-role-secondary">
            {toPersianDigits(5)}
          </span>
          <span id="battlefield-habits-count-unit" className="text-role-muted text-xs">
            پایه
          </span>
        </div>

        <div
          id="battlefield-streak-vitality-badge"
          className={`entity-status-badge border inline-flex items-center gap-2 ${
            isFuture
              ? 'surface-z2 border-standard text-role-secondary font-semibold'
              : computed.isStandard
                ? 'bg-streak-subtle border-streak-subtle text-streak font-bold'
                : isToday || computed.l1Truth === 'unlogged'
                  ? 'surface-z2 border-standard text-role-secondary'
                  : 'bg-danger-subtle border-danger-subtle text-danger font-bold'
          }`}
        >
          <span
            id="battlefield-streak-vitality-icon-wrap"
            className="inline-flex items-center justify-center shrink-0"
          >
            <Flame
              className={`w-3.5 h-3.5 shrink-0 ${
                isFuture
                  ? 'text-role-muted'
                    : computed.isStandard
                    ? 'text-streak fill-streak-subtle'
                    : isToday || computed.l1Truth === 'unlogged'
                      ? 'text-role-muted'
                      : 'text-danger'
              }`}
            />
          </span>
          <span id="battlefield-streak-vitality-label" className="whitespace-nowrap leading-none">
            {isFuture
              ? 'آماده ثبت زنجیره'
              : computed.isStandard
                ? 'زنجیره حفظ شد'
                : isToday
                  ? 'حفظ زنجیره با ۵ پایه'
                  : computed.l1Truth === 'unlogged'
                    ? 'ثبت‌نشده'
                    : 'زنجیره این روز قطع شد'}
          </span>
        </div>
      </div>

      <div id="battlefield-coach-commentary-container" className="min-h-6 pt-0.5">
        <p
          id="battlefield-coach-commentary"
          className="text-sm text-role-secondary font-semibold leading-relaxed"
        >
          {computed.coachStatusLabel}
        </p>
      </div>
    </div>
  );
}
