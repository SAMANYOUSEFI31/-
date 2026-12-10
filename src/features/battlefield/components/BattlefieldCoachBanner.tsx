import React from 'react';
import { Flame } from 'lucide-react';
import { DailyComputed } from '../../../types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';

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
          <span id="battlefield-habits-count-unit" className="text-role-muted text-micro">
            پایه
          </span>
        </div>

        <div
          id="battlefield-streak-vitality-badge"
          className={`entity-status-badge border inline-flex items-center gap-1.5 ${
            isFuture
              ? 'surface-z2 border-standard text-role-secondary font-medium'
              : computed.isStandard
                ? 'bg-orange-subtle border-orange-subtle text-orange font-bold'
                : isToday
                  ? 'surface-z2 border-standard text-role-secondary'
                  : 'bg-alert-subtle border-alert-subtle text-alert font-bold'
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
                    ? 'text-orange fill-orange-500/20'
                    : isToday
                      ? 'text-role-muted'
                      : 'text-alert'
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
                  : 'شکست زنجیره'}
          </span>
        </div>
      </div>

      <div id="battlefield-coach-commentary-container" className="min-h-[1.5rem] pt-0.5">
        <p
          id="battlefield-coach-commentary"
          className="text-xs sm:text-sm text-role-secondary font-medium leading-relaxed"
        >
          {computed.coachStatusLabel}
        </p>
      </div>
    </div>
  );
}
