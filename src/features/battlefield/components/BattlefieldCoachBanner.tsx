import { Badge } from '../../../design-system';
import React from 'react';
import { Flame } from 'lucide-react';
import { DailyComputed } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { PILLAR_COUNT } from '../../../../shared/engine/bushidoCalculations';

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
        <Badge id="battlefield-habits-count-badge">
          <span id="battlefield-habits-count-current" className="font-bold text-role-primary">
            {toPersianDigits(computed.pillarsDoneCount)}
          </span>
          <span id="battlefield-habits-count-separator" className="text-role-muted">
            از
          </span>
          <span id="battlefield-habits-count-total" className="font-bold text-role-secondary">
            {toPersianDigits(PILLAR_COUNT)}
          </span>
          <span id="battlefield-habits-count-unit" className="text-role-muted text-xs">
            پایه
          </span>
        </Badge>

        <Badge intent={isFuture ? 'neutral' : computed.isStandard ? 'streak' : isToday || computed.l1Truth === 'unlogged' ? 'neutral' : 'danger'}
          id="battlefield-streak-vitality-badge">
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
                  ? 'حفظ زنجیره با ۴ پایه'
                  : computed.l1Truth === 'unlogged'
                    ? 'ثبت‌نشده'
                    : 'زنجیره این روز قطع شد'}
          </span>
        </Badge>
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
