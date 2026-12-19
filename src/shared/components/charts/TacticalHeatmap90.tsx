import React, { useMemo } from 'react';
import { DailyLog, Cycle, CycleMetrics } from '../../../../shared/types';
import { addDaysToDate, formatPersianDate } from '../../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../utils/logicalDayLock';
import { computeDailyProperties } from '../../../../shared/engine/bushidoCalculations';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { resolveCycleLengthDays } from '../../../../shared/config/cycleConfig';
import { 
  Calendar
} from 'lucide-react';

interface TacticalHeatmap90Props {
  currentCycle?: Cycle | null;
  metrics?: CycleMetrics | null;
  logs: DailyLog[];
  nightOwlCutoffHour?: number;
}

const TacticalHeatmap90Component: React.FC<TacticalHeatmap90Props> = ({
  currentCycle,
  metrics,
  logs,
  nightOwlCutoffHour = 4
}) => {
  const logicalToday = openLogicalTodayDate(nightOwlCutoffHour);
  const dayCount = resolveCycleLengthDays(currentCycle);

  // Create O(1) date-indexed lookup map for fast lookups across lengthDays cells
  const logsByDate = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (let i = 0; i < logs.length; i++) {
      map.set(logs[i].date, logs[i]);
    }
    return map;
  }, [logs]);

  // Generate unified and precomputed lengthDays array with static classes
  const allDays = useMemo(() => {
    if (!currentCycle) return [];
    return Array.from({ length: dayCount }, (_, idx) => {
      const dayNumber = idx + 1;
      const dateStr = addDaysToDate(currentCycle.startDate, idx);
      const dayLog = logsByDate.get(dateStr);
      const computed = dayLog ? computeDailyProperties(dayLog, logs, logicalToday, currentCycle.startDate) : null;
      const isToday = dateStr === logicalToday;
      const isPast = dateStr < logicalToday;
      const isFuture = dateStr > logicalToday;

      let bgClass = 'surface-z1 text-role-muted border-standard';
      let title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): بدون داده`;
      let mark = '';

      if (isToday) {
        if (computed && computed.statusType === 'standard') {
          if (computed.score === 10) {
            bgClass = 'bg-reward-subtle text-reward border-2 border-reward ring-1  font-bold shadow-raised z-10';
            title = `روز ${toPersianDigits(dayNumber)} (امروز): کمال تعهد ۱۰ از ۱۰ (۵ پایه + ماموریت ویژه)`;
            mark = 'ک';
          } else {
            bgClass = 'bg-success-subtle text-success border-2 border-success ring-1  font-bold shadow-raised z-10';
            title = `روز ${toPersianDigits(dayNumber)} (امروز): روز استاندارد ۸ از ۱۰ (۵ پایه کامل)`;
            mark = 'ا';
          }
        } else {
          // Today in progress (high contrast surface with clean crisp 2px amber border, no black offset gap)
          const habitsDone = computed ? computed.habitsCount : 0;
          bgClass = 'surface-z3 text-role-primary border-2 border-reward ring-1  font-bold z-10 shadow-raised';
          title = `روز ${toPersianDigits(dayNumber)} (امروز نبرد جاری): در حال اجرا (${toPersianDigits(habitsDone)} از ۵ پایه)`;
          mark = 'ج';
        }
      } else if (computed) {
        if (computed.statusType === 'standard') {
          if (computed.score === 10) {
            // 10/10 Gold / Amber Mastery Day
            bgClass = 'bg-reward-subtle text-reward border-reward-subtle font-bold shadow-raised';
            title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): کمال تعهد ۱۰ از ۱۰ (۵ پایه + ماموریت ویژه)`;
            mark = 'ک';
          } else {
            // 8/10 Emerald Standard Day
            bgClass = 'bg-success-subtle text-success border-success-subtle font-bold shadow-raised';
            title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): روز استاندارد ۸ از ۱۰ (۵ پایه کامل)`;
            mark = 'ا';
          }
        } else if (computed.l1Truth === 'unlogged' || computed.statusType === 'unlogged') {
          bgClass = 'surface-z0 text-role-muted border-subtle';
          title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): ثبت‌نشده`;
          mark = 'ث';
        } else if (computed.statusType === 'incomplete') {
          bgClass = 'bg-danger-subtle text-danger border-danger-subtle font-bold shadow-raised';
          title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): روز ناقص (کالبدشکافی اختیاری)`;
          mark = 'ن';
        } else {
          bgClass = 'bg-resolved-subtle text-resolved border-resolved-subtle font-semibold';
          title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): روز ناقص مرور‌شده (کالبدشکافی)`;
          mark = 'م';
        }
      } else if (isPast) {
        bgClass = 'surface-z0 text-role-muted border-subtle';
        title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): ثبت‌نشده`;
        mark = 'ث';
      }

      return {
        dayNumber,
        dateStr,
        dayNumberPersian: toPersianDigits(dayNumber),
        bgClass,
        title,
        mark
      };
    });
  }, [currentCycle, dayCount, logsByDate, logs, logicalToday]);

  return (
    <div id="tactical-heatmap-container" className="entity-hero-panel w-full max-w-full p-4 sm:p-5 md:p-7 space-y-4 sm:space-y-5 overflow-hidden" dir="rtl">
      {/* Header & Unified Summary */}
      <div id="tactical-heatmap-header-row" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div className="flex items-center gap-3">
          <div id="tactical-heatmap-icon-wrap" className="w-10 h-10 sm:w-12 sm:h-12 radius-control surface-z2 flex items-center justify-center text-role-secondary shadow-raised shrink-0">
            <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-role-secondary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 id="tactical-heatmap-heading" className="text-base font-bold text-role-primary truncate">
                ماتریس تاکتیکی {toPersianDigits(dayCount)} روزه
              </h2>
              <span id="tactical-heatmap-elapsed-badge" className="surface-z2 text-role-secondary text-xs px-2 py-1 radius-pill font-bold select-none pointer-events-none cursor-default font-mono shrink-0">
                روز {toPersianDigits(metrics?.elapsedDays || 0)} از {toPersianDigits(dayCount)}
              </span>
            </div>
            <p id="tactical-heatmap-description" className="text-xs text-role-secondary mt-0.5 sm:mt-1 leading-relaxed">
              وضعیت هر روز این چرخه در یک نما
            </p>
          </div>
        </div>

        {/* Legend Badges */}
        <div id="tactical-heatmap-legend" className="flex items-center gap-2 text-xs text-role-secondary flex-wrap">
          <div className="inline-flex items-center gap-2 surface-z2 px-2 py-1 radius-pill text-role-secondary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill bg-reward-subtle border border-reward-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">ک کمال ۱۰/۱۰</span>
          </div>
          <div className="inline-flex items-center gap-2 surface-z2 px-2 py-1 radius-pill text-role-secondary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill bg-success-subtle border border-success-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">ا استاندارد ۸/۱۰</span>
          </div>
          <div className="inline-flex items-center gap-2 surface-z2 px-2 py-1 radius-pill text-role-primary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill surface-z3 border border-reward ring-1 shrink-0"></span>
            <span className="whitespace-nowrap leading-none">ج امروز جاری</span>
          </div>
          <div className="inline-flex items-center gap-2 surface-z2 px-2 py-1 radius-pill text-role-secondary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill bg-danger-subtle border border-danger-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">ن روز ناقص</span>
          </div>
          <div className="inline-flex items-center gap-2 surface-z2 px-2 py-1 radius-pill text-role-secondary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill bg-resolved-subtle border border-resolved-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">م مرور‌شده</span>
          </div>
          <div className="inline-flex items-center gap-2 surface-z2 px-2 py-1 radius-pill text-role-muted select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill surface-z0 border border-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">ث ثبت‌نشده</span>
          </div>
          <div className="inline-flex items-center gap-2 surface-z2 px-2 py-1 radius-pill text-role-muted select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill surface-z1 border border-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">روزهای آینده</span>
          </div>
        </div>
      </div>

      {/* Unified 90-Cell Tactical Grid */}
      <div id="tactical-heatmap-grid-wrap" className="w-full max-w-full surface-z2 radius-container p-2 sm:p-4 md:p-5 overflow-hidden touch-pan-y">
        <div
          id="tactical-heatmap-grid"
          role="group"
          aria-label="وضعیت روزهای این چرخه"
          className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-15 lg:grid-cols-18 gap-1 sm:gap-2 w-full"
        >
          {allDays.map(cell => (
            <div
              id={`tactical-heatmap-cell-${cell.dayNumber}`}
              key={cell.dayNumber}
              role="img"
              aria-label={cell.title}
              title={cell.title}
              className={`min-h-11 h-10 sm:h-11 md:h-12 w-full min-w-0 radius-control-sm border text-sm font-mono flex flex-col items-center justify-center cursor-default select-none ${cell.bgClass}`}
            >
              <span className="leading-none">{cell.dayNumberPersian}</span>
              {cell.mark ? (
                <span className="leading-none text-xs" aria-hidden="true">{cell.mark}</span>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const TacticalHeatmap90 = React.memo(TacticalHeatmap90Component);

