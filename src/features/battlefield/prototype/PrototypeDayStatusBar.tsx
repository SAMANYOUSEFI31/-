import React from 'react';
import { Award, CheckCircle2, Clock } from 'lucide-react';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { getCalmCoachLine } from './prototypeData';

export interface PrototypeDayStatusBarProps {
  pillarsDoneCount: number;
  pillarsTotal: number;
  isStandard: boolean;
  isMastery: boolean;
  hasGoals: boolean;
  isMissionDone: boolean;
}

export const PrototypeDayStatusBar: React.FC<PrototypeDayStatusBarProps> = ({
  pillarsDoneCount,
  pillarsTotal,
  isStandard,
  isMastery,
  hasGoals,
  isMissionDone,
}) => {
  const remaining = Math.max(0, pillarsTotal - pillarsDoneCount);
  const coachLine = getCalmCoachLine({
    pillarsDoneCount,
    isStandard,
    isMastery,
    hasGoals,
    isMissionDone,
  });

  const containerBorder = isMastery
    ? 'border-reward-subtle'
    : isStandard
      ? 'border-success-subtle'
      : 'border-standard';

  const progressAriaLabel = isMastery
    ? 'پیشرفت روز: روز پیشرو، ۴ پایه و مأموریت امروز انجام شد'
    : isStandard
      ? 'پیشرفت روز: روز استاندارد، ۴ از ۴ پایه انجام شد'
      : `پیشرفت روز: ${toPersianDigits(pillarsDoneCount)} از ${toPersianDigits(pillarsTotal)} پایه`;

  return (
    <section
      id="prototype-day-status-bar"
      aria-label="وضعیت روز"
      className={`w-full surface-z1 border ${containerBorder} radius-container p-4 sm:p-5 shadow-raised space-y-3 transition-colors duration-150`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 min-w-0">
          {isMastery ? (
            <>
              <Award className="w-5 h-5 text-reward shrink-0" aria-hidden="true" />
              <span className="text-base font-bold text-reward leading-none whitespace-nowrap">
                روز پیشرو
              </span>
              <span className="text-xs font-semibold text-role-secondary font-mono leading-none whitespace-nowrap">
                {toPersianDigits(pillarsDoneCount)} پایه + مأموریت
              </span>
            </>
          ) : isStandard ? (
            <>
              <CheckCircle2 className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
              <span className="text-base font-bold text-success leading-none whitespace-nowrap">
                روز استاندارد
              </span>
              <span className="text-xs font-semibold text-role-secondary font-mono leading-none whitespace-nowrap">
                {toPersianDigits(pillarsDoneCount)} از {toPersianDigits(pillarsTotal)} پایه
              </span>
            </>
          ) : (
            <span className="text-base font-bold text-role-primary font-mono inline-flex items-baseline gap-1 leading-none whitespace-nowrap">
              <span>{toPersianDigits(pillarsDoneCount)}</span>
              <span className="text-xs font-semibold text-role-muted">از</span>
              <span>{toPersianDigits(pillarsTotal)}</span>
              <span className="text-xs font-semibold text-role-secondary font-sans">پایه</span>
            </span>
          )}
        </div>

        <div
          id="prototype-day-status-pill"
          className={`entity-status-badge border inline-flex items-center gap-1 ${
            isMastery
              ? 'bg-reward-subtle text-reward border-reward-subtle'
              : isStandard
                ? 'bg-success-subtle text-success border-success-subtle'
                : 'surface-z2 border-standard text-role-secondary'
          }`}
        >
          {isMastery ? (
            <>
              <Award className="w-3.5 h-3.5 text-reward shrink-0" aria-hidden="true" />
              <span className="leading-none">پایه و هدف هم‌راستا</span>
            </>
          ) : isStandard ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
              <span className="leading-none">تثبیت شد</span>
            </>
          ) : (
            <>
              <Clock className="w-3.5 h-3.5 text-role-muted shrink-0" aria-hidden="true" />
              <span className="leading-none font-mono">
                {pillarsDoneCount === 0
                  ? 'در جریان امروز'
                  : `${toPersianDigits(remaining)} پایه باقی‌مانده`}
              </span>
            </>
          )}
        </div>
      </div>

      <div
        id="prototype-day-progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={pillarsTotal}
        aria-valuenow={pillarsDoneCount}
        aria-label={progressAriaLabel}
        className="flex items-center gap-2 w-full select-none pointer-events-none"
      >
        <div className="flex items-center gap-1 flex-1 min-w-0">
          {Array.from({ length: pillarsTotal }).map((_, index) => {
            const isFilled = index < pillarsDoneCount;
            const segmentTone = !isFilled
              ? 'bg-neutral-subtle'
              : isMastery
                ? 'bg-reward-bold'
                : isStandard
                  ? 'bg-success-bold'
                  : 'bg-neutral-bold';

            return (
              <div
                key={index}
                className={`h-2 flex-1 radius-pill transition-colors duration-150 ${segmentTone}`}
              />
            );
          })}
        </div>

        {hasGoals ? (
          <div className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
            <div
              className={`h-2 w-10 sm:w-12 radius-pill transition-colors duration-150 ${
                isMastery
                  ? 'bg-reward-bold'
                  : isMissionDone
                    ? 'bg-reward-subtle border border-reward-subtle'
                    : 'bg-neutral-subtle'
              }`}
            />
            <Award
              className={`w-3.5 h-3.5 shrink-0 transition-colors duration-150 ${
                isMastery || isMissionDone ? 'text-reward' : 'text-role-muted'
              }`}
            />
          </div>
        ) : null}
      </div>

      <p
        id="prototype-day-coach-line"
        className="text-xs text-role-secondary leading-relaxed text-start"
      >
        {coachLine}
      </p>
    </section>
  );
};
