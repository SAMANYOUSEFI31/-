import React, { Suspense } from 'react';
import { motion } from 'motion/react';
import { Cycle, CycleMetrics, DailyLog } from '../../../types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { ChartLoadingFallback } from '../../../shared/components/charts/ChartLoadingFallback';
import {
  Flame, CheckCircle2, Award, AlertOctagon, ShieldCheck, AlertTriangle,
  Scale, Trophy, Activity, Zap, Clock, Calendar, Compass, Sparkles, Archive,
  ShieldAlert, BarChart3
} from 'lucide-react';

const HabitFidelityMatrix = React.lazy(() =>
  import('../../../shared/components/charts/HabitFidelityMatrix').then(m => ({ default: m.HabitFidelityMatrix }))
);
const TacticalHeatmap90 = React.lazy(() =>
  import('../../../shared/components/charts/TacticalHeatmap90').then(m => ({ default: m.TacticalHeatmap90 }))
);

export interface DashboardOverviewTabProps {
  [key: string]: any;
}

export const DashboardOverviewTab: React.FC<DashboardOverviewTabProps> = (props) => {
  const {
    allTimeMaxScore,
    allTimeMaxStandardDays,
    allTimeMaxStreak,
    metrics,
    navDirection
  } = props;

  return (
          <motion.div
            key="overview"
            initial={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? -16 : 16) : 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? 16 : -16) : 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
            className="space-y-6 sm:space-y-8"
          >
            {/* T9 (owner decision 15): no closed day yet → one honest line instead of six zero tiles. */}
            {metrics.evaluatedDays === 0 ? (
              <div
                id="dashboard-overview-no-closed-day"
                className="entity-metric-card p-4 text-xs text-role-secondary leading-relaxed text-right"
              >
                هنوز روزی بسته نشده
              </div>
            ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
              {/* Streak Card (Tactical Orange) */}
              <div className="entity-metric-card p-4 min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">زنجیرهٔ این چرخه</span>
                  <div className="w-7 h-7 radius-component bg-orange-subtle border border-orange-subtle flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4 text-orange" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-orange leading-none my-1">
                  {toPersianDigits(metrics.pureStreak)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-micro text-role-secondary leading-tight text-right">
                  سقف دوره: {toPersianDigits(metrics.maxPureStreak)} روز
                </p>
              </div>

              {/* Standard Days (Emerald) */}
              <div className="entity-metric-card p-4 min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">روزهای استاندارد</span>
                  <div className="w-7 h-7 radius-component bg-emerald-subtle flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-emerald leading-none my-1">
                  {toPersianDigits(metrics.standardDaysCount)} <span className="text-xs text-role-muted font-normal">/ {toPersianDigits(metrics.logsCount)}</span>
                </div>
                <p className="text-micro text-role-secondary leading-tight text-right">
                  {metrics.logsCount > 0
                    ? `نرخ موفقیت: ${toPersianDigits(Math.round((metrics.standardDaysCount / metrics.logsCount) * 100))}٪`
                    : 'هنوز روزی ثبت نشده'}
                </p>
              </div>

              {/* Total Score (Amber) */}
              <div className="entity-metric-card p-4 min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">مجموع امتیاز</span>
                  <div className="w-7 h-7 radius-component bg-amber-subtle flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4 text-amber" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-amber leading-none my-1">
                  {toPersianDigits(metrics.totalScore)}
                </div>
                <p className="text-micro text-role-secondary leading-tight text-right">
                  سقف دوره‌ای: {toPersianDigits(metrics.elapsedDays * 10)}
                </p>
              </div>

              {/* Incomplete days (S2b: replaces debt counter) */}
              <div className="entity-metric-card p-4 min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">روزهای ناقص</span>
                  <div className="w-7 h-7 radius-component surface-z2 border-standard flex items-center justify-center shrink-0 text-role-secondary">
                    <AlertTriangle className="w-4 h-4 text-role-secondary" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-role-primary leading-none my-1">
                  {toPersianDigits(metrics.incompleteDaysCount)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-micro text-role-secondary leading-tight text-right">
                  ثبت واقعی زیر استاندارد
                </p>
              </div>

              {/* Reviewed incomplete (violet) */}
              <div className="entity-metric-card p-4 min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">مرور‌شده</span>
                  <div className="w-7 h-7 radius-component bg-purple-subtle border border-purple-subtle flex items-center justify-center shrink-0 text-purple">
                    <ShieldCheck className="w-4 h-4 text-purple" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-purple leading-none my-1">
                  {toPersianDigits(metrics.incompleteReviewedCount)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-micro text-role-secondary leading-tight text-right">
                  کالبدشکافی اختیاری بسته‌شده
                </p>
              </div>

              {/* Unlogged */}
              <div className="entity-metric-card p-4 min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">ثبت‌نشده</span>
                  <div className="w-7 h-7 radius-component surface-z2 border-standard flex items-center justify-center shrink-0 text-role-muted">
                    <AlertOctagon className="w-4 h-4 text-role-muted" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-role-primary leading-none my-1">
                  {toPersianDigits(metrics.unloggedDaysCount)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-micro text-role-secondary leading-tight text-right">
                  بدون ردیف ثبت
                </p>
              </div>
            </div>
            )}

            {/* Hall of Records & Benchmark Comparison (تالار رکوردها و معیارهای کلان) */}
            <div className="entity-hero-panel p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 radius-card surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
                    <Trophy className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-role-primary">
                      تالار رکوردها و قله‌های دیسیپلین
                    </h3>
                  </div>
                </div>
              </div>

              {/* 1→2→3 columns: avoid crushing Persian labels at tablet (768) */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 pt-1">
                {/* Record 1: All-Time Longest Streak (Tactical Orange/Flame) */}
                <div className="entity-metric-card-nested p-4 space-y-2.5 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span className="text-xs text-role-secondary font-medium leading-snug min-w-0 flex-1">
                      طولانی‌ترین زنجیره تاریخ
                    </span>
                    <div className="w-8 h-8 radius-component bg-orange-subtle border border-orange-subtle flex items-center justify-center shrink-0">
                      <Flame className="w-4 h-4 text-orange" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-2xl sm:text-3xl font-black font-mono text-orange">
                      {toPersianDigits(allTimeMaxStreak)}
                    </span>
                    <span className="text-xs text-role-secondary font-mono">روز متوالی</span>
                  </div>
                  <div className="text-micro text-role-secondary flex items-center justify-between gap-2">
                    <span className="shrink-0">در چرخه فعلی:</span>
                    <span className="font-bold text-orange font-mono whitespace-nowrap">
                      {toPersianDigits(metrics.maxPureStreak)} روز
                    </span>
                  </div>
                </div>

                {/* Record 2: Max Standard Days (Vitality Emerald) */}
                <div className="entity-metric-card-nested p-4 space-y-2.5 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span className="text-xs text-role-secondary font-medium leading-snug min-w-0 flex-1">
                      بیشترین روزهای استاندارد
                    </span>
                    <div className="w-8 h-8 radius-component bg-emerald-subtle border border-emerald-subtle flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-2xl sm:text-3xl font-black font-mono text-emerald">
                      {toPersianDigits(allTimeMaxStandardDays)}
                    </span>
                    <span className="text-xs text-role-secondary font-mono">روز (۵/۵ کامل)</span>
                  </div>
                  <div className="text-micro text-role-secondary flex items-center justify-between gap-2">
                    <span className="shrink-0">در چرخه فعلی:</span>
                    <span className="font-bold text-emerald font-mono whitespace-nowrap">
                      {toPersianDigits(metrics.standardDaysCount)} روز
                    </span>
                  </div>
                </div>

                {/* Record 3: Highest Score Accumulated (Imperial Amber) */}
                <div className="entity-metric-card-nested p-4 space-y-2.5 min-w-0 md:col-span-2 xl:col-span-1">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span className="text-xs text-role-secondary font-medium leading-snug min-w-0 flex-1">
                      بالاترین امتیاز کسب‌شده
                    </span>
                    <div className="w-8 h-8 radius-component bg-amber-subtle border border-amber-subtle flex items-center justify-center shrink-0">
                      <Award className="w-4 h-4 text-amber" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-2xl sm:text-3xl font-black font-mono text-amber">
                      {toPersianDigits(allTimeMaxScore)}
                    </span>
                    <span className="text-xs text-role-secondary font-mono">امتیاز کل</span>
                  </div>
                  <div className="text-micro text-role-secondary flex items-center justify-between gap-2">
                    <span className="shrink-0">در چرخه فعلی:</span>
                    <span className="font-bold text-amber font-mono whitespace-nowrap">
                      {toPersianDigits(metrics.totalScore)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
  );
};
