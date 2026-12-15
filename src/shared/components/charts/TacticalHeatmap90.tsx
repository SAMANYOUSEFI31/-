import React, { useMemo } from 'react';
import { DailyLog, Cycle, CycleMetrics } from '../../../types';
import { addDaysToDate, formatPersianDate, getLogicalTodayDate } from '../../utils/dateUtils';
import { computeDailyProperties } from '../../../engine/bushidoCalculations';
import { toPersianDigits } from '../../utils/numberUtils';
import { resolveCycleLengthDays } from '../../../config/cycleConfig';
import { 
  Calendar
} from 'lucide-react';

interface TacticalHeatmap90Props {
  currentCycle?: Cycle | null;
  metrics?: CycleMetrics | null;
  logs: DailyLog[];
  nightOwlCutoffHour?: number;
  onSelectDate: (date: string) => void;
}

const TacticalHeatmap90Component: React.FC<TacticalHeatmap90Props> = ({
  currentCycle,
  metrics,
  logs,
  nightOwlCutoffHour = 4,
  onSelectDate
}) => {
  const logicalToday = getLogicalTodayDate(nightOwlCutoffHour);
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

      let bgClass = 'surface-z1 text-role-muted border-standard border-hover hover:text-role-secondary';
      let title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): بدون داده`;

      if (isToday) {
        if (computed && computed.statusType === 'standard') {
          if (computed.score === 10) {
            bgClass = 'bg-reward-subtle text-reward border-2 border-reward ring-1  font-bold shadow-raised z-10';
            title = `روز ${toPersianDigits(dayNumber)} (امروز): کمال تعهد ۱۰ از ۱۰ (۵ پایه + ماموریت ویژه)`;
          } else {
            bgClass = 'bg-success-subtle text-success border-2 border-success ring-1  font-bold shadow-raised z-10';
            title = `روز ${toPersianDigits(dayNumber)} (امروز): روز استاندارد ۸ از ۱۰ (۵ پایه کامل)`;
          }
        } else {
          // Today in progress (high contrast surface with clean crisp 2px amber border, no black offset gap)
          const habitsDone = computed ? computed.habitsCount : 0;
          bgClass = 'surface-z3 text-role-primary border-2 border-reward ring-1  font-bold z-10 shadow-raised';
          title = `روز ${toPersianDigits(dayNumber)} (امروز نبرد جاری): در حال اجرا (${toPersianDigits(habitsDone)} از ۵ پایه)`;
        }
      } else if (computed) {
        if (computed.statusType === 'standard') {
          if (computed.score === 10) {
            // 10/10 Gold / Amber Mastery Day
            bgClass = 'bg-reward-subtle text-reward border-reward-subtle font-bold shadow-raised';
            title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): کمال تعهد ۱۰ از ۱۰ (۵ پایه + ماموریت ویژه)`;
          } else {
            // 8/10 Emerald Standard Day
            bgClass = 'bg-success-subtle text-success border-success-subtle font-bold shadow-raised';
            title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): روز استاندارد ۸ از ۱۰ (۵ پایه کامل)`;
          }
        } else if (computed.statusType === 'incomplete') {
          bgClass = 'bg-danger-subtle text-danger border-danger-subtle font-bold shadow-raised';
          title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): روز ناقص (کالبدشکافی اختیاری)`;
        } else {
          bgClass = 'bg-resolved-subtle text-resolved border-resolved-subtle font-semibold';
          title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): روز ناقص مرور‌شده (کالبدشکافی)`;
        }
      } else if (isPast) {
        bgClass = 'surface-z0 text-role-muted/60 border-subtle';
        title = `روز ${toPersianDigits(dayNumber)} (${formatPersianDate(dateStr, { short: true })}): ثبت‌نشده`;
      }

      return {
        dayNumber,
        dateStr,
        dayNumberPersian: toPersianDigits(dayNumber),
        bgClass,
        title
      };
    });
  }, [currentCycle, dayCount, logsByDate, logs, logicalToday]);

  return (
    <div id="tactical-heatmap-container" className="entity-hero-panel w-full max-w-full p-3.5 sm:p-5 md:p-7 space-y-4 sm:space-y-5 overflow-hidden" dir="rtl">
      {/* Header & Unified Summary */}
      <div id="tactical-heatmap-header-row" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 pb-1">
        <div className="flex items-center gap-3">
          <div id="tactical-heatmap-icon-wrap" className="w-10 h-10 sm:w-12 sm:h-12 radius-control surface-z2 flex items-center justify-center text-role-secondary shadow-raised shrink-0">
            <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-role-secondary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 id="tactical-heatmap-heading" className="text-base font-bold text-role-primary truncate">
                ماتریس تاکتیکی {toPersianDigits(dayCount)} روزه
              </h2>
              <span id="tactical-heatmap-elapsed-badge" className="surface-z2 text-role-secondary text-xs px-2.5 py-1 radius-pill font-bold select-none pointer-events-none cursor-default font-mono shrink-0">
                روز {toPersianDigits(metrics?.elapsedDays || 0)} از {toPersianDigits(dayCount)}
              </span>
            </div>
            <p id="tactical-heatmap-description" className="text-xs text-role-secondary mt-0.5 sm:mt-1 leading-relaxed">
              نمای سراسری و تعاملی کل چرخه {toPersianDigits(dayCount)} روزه در یک کادر یکپارچه؛ انتخاب هر خانه برای پرش به روز نبرد
            </p>
          </div>
        </div>

        {/* Legend Badges */}
        <div id="tactical-heatmap-legend" className="flex items-center gap-1.5 sm:gap-2 text-xs text-role-secondary flex-wrap">
          <div className="inline-flex items-center gap-1.5 surface-z2 px-2.5 py-1 radius-pill text-role-secondary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill bg-reward-subtle border border-reward-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">کمال ۱۰/۱۰</span>
          </div>
          <div className="inline-flex items-center gap-1.5 surface-z2 px-2.5 py-1 radius-pill text-role-secondary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill bg-success-subtle border border-success-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">استاندارد ۸/۱۰</span>
          </div>
          <div className="inline-flex items-center gap-1.5 surface-z2 px-2.5 py-1 radius-pill text-role-primary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill surface-z3 border border-reward ring-1 shrink-0"></span>
            <span className="whitespace-nowrap leading-none">امروز جاری</span>
          </div>
          <div className="inline-flex items-center gap-1.5 surface-z2 px-2.5 py-1 radius-pill text-role-secondary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill bg-danger-subtle border border-danger-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">روز ناقص</span>
          </div>
          <div className="inline-flex items-center gap-1.5 surface-z2 px-2.5 py-1 radius-pill text-role-secondary select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill bg-resolved-subtle border border-resolved-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">مرور‌شده</span>
          </div>
          <div className="inline-flex items-center gap-1.5 surface-z2 px-2.5 py-1 radius-pill text-role-muted select-none pointer-events-none whitespace-nowrap">
            <span className="w-2.5 h-2.5 radius-pill surface-z1 border border-subtle shrink-0"></span>
            <span className="whitespace-nowrap leading-none">روزهای آینده</span>
          </div>
        </div>
      </div>

      {/* Unified 90-Cell Tactical Grid */}
      <div id="tactical-heatmap-grid-wrap" className="w-full max-w-full surface-z2 radius-container p-2 sm:p-3.5 md:p-5 overflow-hidden touch-pan-y">
        <div id="tactical-heatmap-grid" className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-[repeat(15,minmax(0,1fr))] lg:grid-cols-[repeat(18,minmax(0,1fr))] gap-1 sm:gap-1.5 md:gap-2 w-full">
          {allDays.map(cell => (
            <button
              id={`tactical-heatmap-cell-${cell.dayNumber}`}
              key={cell.dayNumber}
              type="button"
              onClick={() => onSelectDate(cell.dateStr)}
              title={cell.title}
              className={`min-h-11 h-10 sm:h-11 md:h-12 w-full min-w-0 radius-control-sm border text-sm font-mono flex flex-col items-center justify-center transition-colors duration-[var(--duration-fast)] motion-reduce:transition-none hover:brightness-110 active:brightness-95 cursor-pointer touch-manipulation select-none focus-ring-tactical ${cell.bgClass}`}
            >
              <span className="leading-none">{cell.dayNumberPersian}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const TacticalHeatmap90 = React.memo(TacticalHeatmap90Component);

