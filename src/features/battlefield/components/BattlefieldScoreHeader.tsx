import React from 'react';
import { Swords, ShieldCheck, Compass, Clock, AlertTriangle } from 'lucide-react';
import { DailyComputed } from '../../../types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';

export interface BattlefieldScoreHeaderProps {
  computed: DailyComputed;
  isFuture: boolean;
  isToday: boolean;
  /** Optional width overrides for Adaptive Shell aside (lg+) */
  className?: string;
}

/** Daily score card: value, status ribbon, and 10-segment gauge. */
export function BattlefieldScoreHeader({
  computed,
  isFuture,
  isToday,
  className = '',
}: BattlefieldScoreHeaderProps) {
  return (
    <div
      id="battlefield-score-card"
      className={`entity-metric-card-nested w-full max-w-[260px] mx-auto md:max-w-none md:w-[220px] aspect-[1.618/1] sm:aspect-auto shrink-0 p-3.5 sm:p-4 flex flex-col items-center justify-center gap-2.5 text-center shadow-subtle ${className}`.trim()}
    >
      <div
        id="battlefield-score-header"
        className="text-micro text-role-secondary font-medium flex items-center justify-center gap-1.5 whitespace-nowrap select-none pointer-events-none"
      >
        <span id="battlefield-score-header-label">امتیاز ارزش روز</span>
      </div>

      <div
        id="battlefield-score-value"
        className={`text-3xl sm:text-4xl font-black font-mono flex items-baseline justify-center gap-1.5 ${
          isFuture
            ? 'text-role-muted'
            : computed.score === 10
              ? 'text-amber'
              : computed.isStandard
                ? 'text-emerald'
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
      </div>

      <div
        id="battlefield-score-ribbon"
        className="flex items-center justify-center h-6 select-none pointer-events-none w-full"
      >
        {computed.score === 10 ? (
          <div
            id="battlefield-score-status-badge"
            className="entity-status-badge bg-amber-subtle text-amber border border-amber-subtle inline-flex items-center gap-1.5"
          >
            <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
              <Swords className="w-3.5 h-3.5 text-amber" />
            </span>
            <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
              کمال تعهد
            </span>
          </div>
        ) : computed.isStandard ? (
          <div
            id="battlefield-score-status-badge"
            className="entity-status-badge bg-emerald-subtle text-emerald border border-emerald-subtle inline-flex items-center gap-1.5"
          >
            <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald" />
            </span>
            <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
              روز استاندارد
            </span>
          </div>
        ) : computed.statusType === 'burned_resolved' ? (
          <div
            id="battlefield-score-status-badge"
            className="entity-status-badge bg-purple-subtle text-purple border border-purple-subtle inline-flex items-center gap-1.5"
          >
            <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-purple" />
            </span>
            <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
              پرونده مختومه
            </span>
          </div>
        ) : isFuture ? (
          <div
            id="battlefield-score-status-badge"
            className="entity-status-badge surface-z3 text-role-secondary inline-flex items-center gap-1.5"
          >
            <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
              <Compass className="w-3.5 h-3.5 text-role-muted" />
            </span>
            <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
              روز آینده
            </span>
          </div>
        ) : isToday ? (
          <div
            id="battlefield-score-status-badge"
            className="entity-status-badge surface-z2 border-standard text-role-secondary inline-flex items-center gap-1.5"
          >
            <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 text-role-muted" />
            </span>
            <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
              در جریان اجرای نبرد
            </span>
          </div>
        ) : (
          <div
            id="battlefield-score-status-badge"
            className="entity-status-badge bg-debt-subtle text-debt border border-debt-subtle inline-flex items-center gap-1.5"
          >
            <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
              <AlertTriangle className="w-3.5 h-3.5 text-debt" />
            </span>
            <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
              بدهی دیسیپلین
            </span>
          </div>
        )}
      </div>

      <div
        id="battlefield-score-gauge"
        className="entity-gauge-track select-none pointer-events-none"
      >
        {Array.from({ length: 10 }).map((_, idx) => {
          const segmentIndex = idx + 1;
          const isFilled = computed.score >= segmentIndex;
          return (
            <div
              id={`battlefield-gauge-segment-${segmentIndex}`}
              key={idx}
              className={`h-2 flex-1 radius-capsule border transition-colors duration-150 ${
                isFilled
                  ? computed.score === 10
                    ? 'bg-amber border-amber'
                    : computed.isStandard
                      ? 'bg-emerald border-emerald'
                      : 'bg-role-secondary border-standard'
                  : 'surface-z0 border-subtle'
              }`}
              title={`قطعه ${toPersianDigits(segmentIndex)} از ۱۰`}
            />
          );
        })}
      </div>
    </div>
  );
}
