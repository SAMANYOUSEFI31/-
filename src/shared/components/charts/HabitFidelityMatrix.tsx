import React, { useMemo } from 'react';
import { DailyLog, Cycle, CycleMetrics } from '../../../../shared/types';
import { resolveFoundationHabits } from '../../../../shared/engine/bushidoCalculations';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { 
  Sun, 
  Dumbbell, 
  BookOpen, 
  PenTool, 
  Briefcase, 
  Rocket, 
  ShieldCheck, 
  Layers, 
  CheckCircle2 
} from 'lucide-react';

interface HabitFidelityMatrixProps {
  currentCycle?: Cycle | null;
  metrics?: CycleMetrics | null;
  logs: DailyLog[];
}

const HabitFidelityMatrixComponent: React.FC<HabitFidelityMatrixProps> = ({
  currentCycle,
  metrics,
  logs
}) => {
  // ADR-023 §5: no closed day → no rate or tier. Today in progress is never evaluated.
  const hasData = (metrics?.evaluatedDays ?? 0) > 0;
  const {
    habitStats,
    specialMissionRate,
    specialMissionCount,
    activeBase,
    averageFidelity,
    totalLogs
  } = useMemo(() => {
    if (!currentCycle || !metrics) {
      return {
        habitStats: [],
        specialMissionRate: 0,
        specialMissionCount: 0,
        activeBase: 0,
        averageFidelity: 0,
        totalLogs: 0
      };
    }

    const cycleLogs = logs.filter(
      l => l.cycleId === currentCycle.id || (l.date >= currentCycle.startDate && l.date <= currentCycle.endDate)
    );

    const totalLogs = cycleLogs.length;
    const base = Math.max(1, totalLogs);

    // Calculate statistics for all 5 foundation habits (5th may be user-labeled)
    const foundationHabits = resolveFoundationHabits(currentCycle);
    const stats = foundationHabits.map(h => {
      const successCount = cycleLogs.filter(l => l[h.key]).length;
      const ratePct = totalLogs > 0 ? Math.round((successCount / base) * 100) : 0;
      
      let tierLabel = 'پایدار';
      let tierColor = 'text-success bg-success-subtle border-success-subtle';
      let barColor = 'bg-success-bold';

      if (!hasData) {
        tierLabel = 'هنوز داده‌ای نیست';
        tierColor = 'text-role-secondary surface-z1 border-standard';
        barColor = 'surface-z1';
      } else if (ratePct < 70) {
        tierLabel = 'نیاز به توجه';
        tierColor = 'text-danger bg-danger-subtle border-danger-subtle';
        barColor = 'bg-danger-bold';
      } else if (ratePct < 85) {
        tierLabel = 'قابل قبول';
        tierColor = 'text-reward bg-reward-subtle border-reward-subtle';
        barColor = 'bg-reward-bold';
      }

      return {
        ...h,
        successCount,
        ratePct,
        tierLabel,
        tierColor,
        barColor
      };
    });

    const missionCount = cycleLogs.filter(l => l.specialMission).length;
    const missionRate = totalLogs > 0 ? Math.round((missionCount / totalLogs) * 100) : 0;
    const avgFidelity = totalLogs > 0 ? Math.round(stats.reduce((acc, h) => acc + h.ratePct, 0) / stats.length) : 0;

    return {
      habitStats: stats,
      specialMissionRate: missionRate,
      specialMissionCount: missionCount,
      activeBase: base,
      averageFidelity: avgFidelity,
      totalLogs
    };
  }, [logs, hasData, currentCycle.id, currentCycle.startDate, currentCycle.endDate, currentCycle.customHabitTitle, currentCycle.customHabitSubtitle]);

  // Icon mapping for each habit key
  const getIcon = (iconName: string, colorClass: string) => {
    const props = { className: `w-5 h-5 ${colorClass}` };
    switch (iconName) {
      case 'Sun': return <Sun {...props} />;
      case 'Dumbbell': return <Dumbbell {...props} />;
      case 'BookOpen': return <BookOpen {...props} />;
      case 'PenTool': return <PenTool {...props} />;
      case 'Briefcase': return <Briefcase {...props} />;
      default: return <CheckCircle2 {...props} />;
    }
  };

  return (
    <div id="fidelity-matrix-container" className="entity-hero-panel p-5 sm:p-7 space-y-6" dir="rtl">
      {/* Header */}
      <div id="fidelity-matrix-header-row" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div className="flex items-center gap-4">
          <div id="fidelity-matrix-icon-wrap" className="w-12 h-12 radius-control surface-z2 border-standard flex items-center justify-center text-role-secondary shadow-raised shrink-0">
            <Layers className="w-6 h-6 text-role-secondary" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 id="fidelity-matrix-heading" className="text-lg font-bold text-role-primary">
                ماتریس وفاداری به پایه‌ها
              </h2>
              <span id="fidelity-matrix-active-days-badge" className="surface-z2 border-standard text-role-secondary text-xs px-2 py-0.5 radius-pill font-bold select-none pointer-events-none cursor-default font-mono">
                {!hasData ? 'هنوز روزی بسته نشده' : `ارزیابی ${toPersianDigits(activeBase)} روز فعال`}
              </span>
            </div>
            <p id="fidelity-matrix-description" className="text-xs text-role-secondary mt-1">
              تحلیل تفکیکی نرخ وفاداری و پایداری هر یک از ۵ پایه شکست‌ناپذیر در طول چرخه ۹۰ روزه
            </p>
          </div>
        </div>

        {/* Aggregate Pillar Strength Badge */}
        <div id="fidelity-matrix-aggregate-card" className="entity-metric-card-nested px-4 py-2 flex items-center gap-3 self-start sm:self-auto shadow-raised select-none pointer-events-none cursor-default">
          <div id="fidelity-matrix-aggregate-icon-wrap" className={`w-10 h-10 radius-control flex items-center justify-center shrink-0 ${
            !hasData
              ? 'surface-z3 text-role-secondary'
              : 'bg-success-subtle border border-success-subtle text-success'
          }`}>
            <ShieldCheck className={`w-5 h-5 ${!hasData ? 'text-role-secondary' : 'text-success'}`} />
          </div>
          <div className="text-start">
            <span id="fidelity-matrix-aggregate-label" className="text-xs text-role-secondary block font-semibold">وفاداری میانگین پایه‌ها</span>
            <span id="fidelity-matrix-aggregate-value" className={`text-base font-bold font-mono leading-tight ${!hasData ? 'text-role-muted' : 'text-role-primary'}`}>
              {hasData ? `${toPersianDigits(averageFidelity)}٪` : 'هنوز داده‌ای نیست'}
            </span>
          </div>
        </div>
      </div>

      {/* 5 Core Pillars Grid */}
      <div id="fidelity-matrix-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {habitStats.map(habit => (
          <div 
            id={`fidelity-card-habit-${habit.key}`}
            key={habit.key}
            className="entity-metric-card-nested p-4.5 space-y-4"
          >
            {/* Title Row */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 radius-control surface-z3 flex items-center justify-center shrink-0">
                  {getIcon(habit.iconName, 'text-role-primary')}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-role-primary leading-tight">
                    {habit.titleFa}
                  </h4>
                  <p className="text-xs text-role-secondary mt-0.5 leading-normal">
                    {habit.subtitleFa}
                  </p>
                </div>
              </div>

              {/* Rate percentage badge */}
              <div className="text-end shrink-0">
                {hasData ? (
                  <span className="text-lg font-bold font-mono text-role-primary">
                    {toPersianDigits(habit.ratePct)}٪
                  </span>
                ) : null}
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-2">
              <div className="w-full surface-z0 h-2 radius-pill overflow-hidden border-standard">
                <div
                  className={`${habit.barColor} h-full w-full origin-right radius-pill transition-transform duration-[var(--duration-slow)] motion-reduce:transition-none`}
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, habit.ratePct / 100))})` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-role-secondary">
                <span>{hasData ? `${toPersianDigits(habit.successCount)} روز اجرا` : ''}</span>
                <span className={`px-2 py-0.5 radius-pill border text-xs font-bold select-none pointer-events-none cursor-default ${habit.tierColor}`}>
                  {habit.tierLabel}
                </span>
              </div>
            </div>
          </div>
        ))}

        {/* Special Mission Bonus Card (6th Card to complete the layout) */}
        <div id="fidelity-card-special-mission" className="entity-metric-card-nested p-4.5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 radius-control flex items-center justify-center shrink-0 ${
                !hasData
                  ? 'surface-z3 text-role-secondary'
                  : 'bg-reward-subtle border border-reward-subtle text-reward'
              }`}>
                <Rocket className={`w-5 h-5 ${!hasData ? 'text-role-secondary' : 'text-reward'}`} />
              </div>
              <div>
                <h4 className={`text-sm font-bold leading-tight ${!hasData ? 'text-role-primary' : 'text-reward'}`}>
                  ماموریت ویژه
                </h4>
                <p className="text-xs text-role-secondary mt-0.5 leading-normal">
                  ارتقای امتیاز روز از ۸ به ۱۰ (کمال تعهد)
                </p>
              </div>
            </div>

            <div className="text-end shrink-0">
              {hasData ? (
                <span className="text-lg font-bold font-mono text-reward">
                  {toPersianDigits(specialMissionRate)}٪
                </span>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <div className="w-full surface-z0 h-2 radius-pill overflow-hidden border-standard">
              <div
                className={`${!hasData ? 'surface-z1' : 'bg-reward-bold'} h-full w-full origin-right radius-pill transition-transform duration-[var(--duration-slow)] motion-reduce:transition-none`}
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, specialMissionRate / 100))})` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-role-secondary">
              <span>{hasData ? `${toPersianDigits(specialMissionCount)} بار اجرای ماموریت ویژه` : ''}</span>
              <span className={`px-2 py-0.5 radius-pill border text-xs font-bold select-none pointer-events-none cursor-default ${
                !hasData 
                  ? 'surface-z1 border-standard text-role-secondary' 
                  : 'text-reward bg-reward-subtle border-reward-subtle'
              }`}>
                {!hasData ? 'هنوز داده‌ای نیست' : 'ارزش افزوده (+۲)'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HabitFidelityMatrix = React.memo(HabitFidelityMatrixComponent);

