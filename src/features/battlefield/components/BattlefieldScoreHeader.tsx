import { Card, Badge } from '../../../design-system';
import React from 'react';
import { Award, ShieldCheck, Compass, Clock, AlertTriangle } from 'lucide-react';
import { DailyComputed } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { PILLAR_COUNT } from '../../../../shared/engine/bushidoCalculations';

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
  if (computed.isMastery) {
    return (
      <Badge intent="reward" id="battlefield-score-status-badge">
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <Award className="w-3.5 h-3.5 text-reward" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          روز پیشرو
        </span>
      </Badge>
    );
  }
  if (computed.isStandard) {
    return (
      <Badge intent="success" id="battlefield-score-status-badge">
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-success" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          روز استاندارد
        </span>
      </Badge>
    );
  }
  if (computed.statusType === 'reviewed') {
    return (
      <Badge intent="resolved" id="battlefield-score-status-badge">
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-resolved" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          پرونده مختومه
        </span>
      </Badge>
    );
  }
  if (isFuture) {
    return (
      <Badge id="battlefield-score-status-badge">
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <Compass className="w-3.5 h-3.5 text-role-muted" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          روز آینده
        </span>
      </Badge>
    );
  }
  if (isToday) {
    return (
      <Badge id="battlefield-score-status-badge">
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <Clock className="w-3.5 h-3.5 text-role-muted" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          در جریان اجرای نبرد
        </span>
      </Badge>
    );
  }
  if (computed.l1Truth === 'unlogged' || computed.statusType === 'unlogged') {
    return (
      <Badge id="battlefield-score-status-badge">
        <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
          <Compass className="w-3.5 h-3.5 text-role-muted" />
        </span>
        <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
          ثبت‌نشده
        </span>
      </Badge>
    );
  }
  return (
    <Badge intent="danger" id="battlefield-score-status-badge">
      <span id="battlefield-score-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 text-danger" />
      </span>
      <span id="battlefield-score-status-label" className="whitespace-nowrap leading-none">
        روز ناقص
      </span>
    </Badge>
  );
}

/** One segment per pillar (ADR-038): fills with ticks, green at 4/4, amber on «روز پیشرو». */
function ScoreGauge({ computed }: { computed: DailyComputed }) {
  return (
    <div id="battlefield-score-gauge" className="entity-gauge-track select-none pointer-events-none w-full">
      {Array.from({ length: PILLAR_COUNT }).map((_, idx) => {
        const segmentIndex = idx + 1;
        const isFilled = computed.pillarsDoneCount >= segmentIndex;
        return (
          <div
            id={`battlefield-gauge-segment-${segmentIndex}`}
            key={idx}
            className={`h-2 flex-1 radius-pill border transition-colors duration-150 ${
              isFilled
                ? computed.isMastery
                  ? 'bg-reward-bold border-reward'
                  : computed.isStandard
                    ? 'bg-success-bold border-success'
                    : 'bg-text-muted border-standard'
                : 'surface-z0 border-subtle'
            }`}
            title={`پایهٔ ${toPersianDigits(segmentIndex)} از ${toPersianDigits(PILLAR_COUNT)}`}
          />
        );
      })}
    </div>
  );
}

/** Day state: pillars done of 4 plus the standard / «روز پیشرو» badge (no 0..10 score, ADR-038). */
export function BattlefieldScoreHeader({
  computed,
  isFuture,
  isToday,
  className = '',
  variant = 'strip',
}: BattlefieldScoreHeaderProps) {
  if (variant === 'strip') {
    return (
      <Card
        id="battlefield-score-card"
        data-score-variant="strip"
        className={`w-full flex flex-col gap-2 ${className}`.trim()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-baseline gap-2 min-w-0">
            <span
              id="battlefield-score-header-label"
              className="text-xs text-role-secondary font-semibold whitespace-nowrap select-none pointer-events-none"
            >
              پایه‌های روز
            </span>
            <span
              id="battlefield-score-value"
              className={`text-3xl font-bold font-mono inline-flex items-baseline gap-1 ${
 isFuture
 ? 'text-role-muted'
 : computed.isMastery
 ? 'text-reward'
 : computed.isStandard
 ? 'text-success'
 : 'text-role-primary'
 }`}
            >
              <span id="battlefield-score-number" className="leading-none">
                {toPersianDigits(computed.pillarsDoneCount)}
              </span>
              <span
                id="battlefield-score-max"
                className="text-xs font-semibold text-role-muted inline-flex items-center gap-0.5"
              >
                <span id="battlefield-score-max-sep">از</span>
                <span id="battlefield-score-max-num">{toPersianDigits(PILLAR_COUNT)} پایه</span>
              </span>
            </span>
          </div>
          <div id="battlefield-score-ribbon" className="flex items-center select-none pointer-events-none">
            <ScoreStatusBadge computed={computed} isFuture={isFuture} isToday={isToday} />
          </div>
        </div>
        <ScoreGauge computed={computed} />
      </Card>
    );
  }

  return (
    <Card nested
      id="battlefield-score-card"
      data-score-variant="card"
      className={`w-full max-w-xs mx-auto md:max-w-none md:w-56 shrink-0 flex flex-col items-center justify-center gap-2 text-center ${className}`.trim()}
    >
      <div
        id="battlefield-score-header"
        className="text-xs text-role-secondary font-semibold flex items-center justify-center gap-2 whitespace-nowrap select-none pointer-events-none"
      >
        <span id="battlefield-score-header-label">پایه‌های روز</span>
      </div>

      <div
        id="battlefield-score-value"
        className={`text-4xl font-bold font-mono flex items-baseline justify-center gap-2 ${
 isFuture
 ? 'text-role-muted'
 : computed.isMastery
 ? 'text-reward'
 : computed.isStandard
 ? 'text-success'
 : 'text-role-primary'
 }`}
      >
        <span id="battlefield-score-number" className="leading-none">
          {toPersianDigits(computed.pillarsDoneCount)}
        </span>
        <span
          id="battlefield-score-max"
          className="text-xs font-semibold text-role-muted inline-flex items-center gap-2"
        >
          <span id="battlefield-score-max-sep">از</span>
          <span id="battlefield-score-max-num">{toPersianDigits(PILLAR_COUNT)} پایه</span>
        </span>
      </div>

      <div
        id="battlefield-score-ribbon"
        className="flex items-center justify-center h-6 select-none pointer-events-none w-full"
      >
        <ScoreStatusBadge computed={computed} isFuture={isFuture} isToday={isToday} />
      </div>

      <ScoreGauge computed={computed} />
    </Card>
  );
}
