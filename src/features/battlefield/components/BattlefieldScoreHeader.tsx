import React from 'react';
import { Swords, ShieldCheck, Compass, Clock, AlertTriangle } from 'lucide-react';
import { DailyComputed } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';

export interface BattlefieldScoreHeaderProps {
  computed: DailyComputed;
  isFuture: boolean;
  isToday: boolean;
  /** Optional width overrides */
  className?: string;
  /**
   * `card` — nested metric card (legacy / rare).
   * `strip` — compact horizontal score strip in the shared page column (BA-64).
   */
  variant?: 'card' | 'strip';
}

function ScoreStatusBadge({
  computed,
  isFuture,
  isToday,
}: {
  computed: DailyComputed;
  isFuture: boolean;
  isToday: boolean;
}) {
  if (computed.score === 10) {
    return (
      <div
        id="battlefield-score-status-badge"
        className="entity-status-badge bg-reward-subtle text-reward border border-reward-subtle inline-flex items-center gap-2"
      >
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <Swords className="w-3.5 h-3.5 text-reward" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          کمال تعهد
        </span>
      </div>
    );
  }
  if (computed.isStandard) {
    return (
      <div
        id="battlefield-score-status-badge"
        className="entity-status-badge bg-success-subtle text-success border border-success-subtle inline-flex items-center gap-2"
      >
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-success" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          روز استاندارد
        </span>
      </div>
    );
  }
  if (computed.statusType === 'reviewed') {
    return (
      <div
        id="battlefield-score-status-badge"
        className="entity-status-badge bg-resolved-subtle text-resolved border border-resolved-subtle inline-flex items-center gap-2"
      >
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-resolved" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          پرونده مختومه
        </span>
      </div>
    );
  }
  if (isFuture) {
    return (
      <div
        id="battlefield-score-status-badge"
        className="entity-status-badge surface-z3 text-role-secondary inline-flex items-center gap-2"
      >
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <Compass className="w-3.5 h-3.5 text-role-muted" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          روز آینده
        </span>
      </div>
    );
  }
  if (isToday) {
    return (
      <div
        id="battlefield-score-status-badge"
        className="entity-status-badge surface-z2 border-standard text-role-secondary inline-flex items-center gap-2"
      >
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <Clock className="w-3.5 h-3.5 text-role-muted" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          در جریان اجرای نبرد
        </span>
      </div>
    );
  }
  if (computed.l1Truth === 'unlogged' || computed.statusType === 'unlogged') {
    return (
      <div
        id="battlefield-score-status-badge"
        className="entity-status-badge surface-z2 border-standard text-role-secondary inline-flex items-center gap-2"
      >
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <Compass className="w-3.5 h-3.5 text-role-muted" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          ثبت‌نشده
        </span>
      </div>
    );
  }
  return (
    <div
      id="battlefield-score-status-badge"
      className="entity-status-badge bg-danger-subtle text-danger border border-danger-subtle inline-flex items-center gap-2"
    >
      <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 text-danger" />
      </span>
      <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
        روز ناقص
      </span>
    </div>
  );
}

function ScoreGauge({ computed }: { computed: DailyComputed }) {
  return (
    <div id="battlefield-score-gauge" className="entity-gauge-track select-none pointer-events-none w-full">
      {Array.from({ length: 10 }).map((_, idx) => {
        const segmentIndex = idx + 1;
        const isFilled = computed.score >= segmentIndex;
        return (
          <div
            id={`battlefield-gauge-segment-${segmentIndex}`}
            key={idx}
            className={`h-2 flex-1 radius-pill border transition-colors duration-150 ${
              isFilled
                ? computed.score === 10
                  ? 'bg-reward-bold border-reward'
                  : computed.isStandard
                    ? 'bg-success-bold border-success'
                    : 'bg-text-muted border-standard'
                : 'surface-z0 border-subtle'
            }`}
            title={`قطعه ${toPersianDigits(segmentIndex)} از ۱۰`}
          />
        );
      })}
    </div>
  );
}

/** Daily score: compact strip (default) or nested card. */
export function BattlefieldScoreHeader({
  computed,
  isFuture,
  isToday,
  className = '',
  variant = 'strip',
}: BattlefieldScoreHeaderProps) {
  if (variant === 'strip') {
    return (
      <div
        id="battlefield-score-card"
        data-score-variant="strip"
        className={`w-full surface-z1 border-standard radius-container p-3 sm:p-4 shadow-raised flex flex-col gap-2 ${className}`.trim()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-baseline gap-2 min-w-0">
            <span
              id="battlefield-score-header-label"
              className="text-xs text-role-secondary font-semibold whitespace-nowrap select-none pointer-events-none"
            >
              امتیاز ارزش روز
            </span>
            <span
              id="battlefield-score-value"
              className={`text-3xl font-bold font-mono inline-flex items-baseline gap-1 ${
 isFuture
 ? 'text-role-muted'
 : computed.score === 10
 ? 'text-reward'
 : computed.isStandard
 ? 'text-success'
 : 'text-role-primary'
 }`}
            >
              <span id="battlefield-score-number" className="leading-none">
                {toPersianDigits(computed.score)}
              </span>
              <span
                id="battlefield-score-max"
                className="text-xs font-semibold text-role-muted inline-flex items-center gap-0.5"
              >
                <span id="battlefield-score-max-sep">از</span>
                <span id="battlefield-score-max-num">{toPersianDigits(10)}</span>
              </span>
            </span>
          </div>
          <div id="battlefield-score-ribbon" className="flex items-center select-none pointer-events-none">
            <ScoreStatusBadge computed={computed} isFuture={isFuture} isToday={isToday} />
          </div>
        </div>
        <ScoreGauge computed={computed} />
      </div>
    );
  }

  return (
    <div
      id="battlefield-score-card"
      data-score-variant="card"
      className={`entity-metric-card-nested w-full max-w-xs mx-auto md:max-w-none md:w-56 shrink-0 p-4 flex flex-col items-center justify-center gap-2 text-center shadow-raised ${className}`.trim()}
    >
      <div
        id="battlefield-score-header"
        className="text-xs text-role-secondary font-semibold flex items-center justify-center gap-2 whitespace-nowrap select-none pointer-events-none"
      >
        <span id="battlefield-score-header-label">امتیاز ارزش روز</span>
      </div>

      <div
        id="battlefield-score-value"
        className={`text-4xl font-bold font-mono flex items-baseline justify-center gap-2 ${
 isFuture
 ? 'text-role-muted'
 : computed.score === 10
 ? 'text-reward'
 : computed.isStandard
 ? 'text-success'
 : 'text-role-primary'
 }`}
      >
        <span id="battlefield-score-number" className="leading-none">
          {toPersianDigits(computed.score)}
        </span>
        <span
          id="battlefield-score-max"
          className="text-xs font-semibold text-role-muted inline-flex items-center gap-2"
        >
          <span id="battlefield-score-max-sep">از</span>
          <span id="battlefield-score-max-num">{toPersianDigits(10)}</span>
        </span>
      </div>

      <div
        id="battlefield-score-ribbon"
        className="flex items-center justify-center h-6 select-none pointer-events-none w-full"
      >
        <ScoreStatusBadge computed={computed} isFuture={isFuture} isToday={isToday} />
      </div>

      <ScoreGauge computed={computed} />
    </div>
  );
}
