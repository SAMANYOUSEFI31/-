import { Card } from '../../../design-system';
import React, { Suspense } from 'react';
import { motion } from 'motion/react';
import { Cycle, CycleMetrics, DailyLog } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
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
    allTimeMaxMasteryDays,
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
            className="space-y-4"
          >
            {/* T9 (owner decision 15): no closed day yet → one honest line instead of six zero tiles. */}
            {metrics.evaluatedDays === 0 ? (
              <Card
                id="dashboard-overview-no-closed-day"
                layout="copy"
              >
                هنوز روزی بسته نشده
              </Card>
            ) : (
            <div className="grid grid-cols-2 @xl:grid-cols-3 gap-3">
              {/* Primary: cycle adherence. Unlogged stays in the denominator, never as missed. */}
              <Card layout="metric" className="flex flex-col justify-between col-span-2 @xl:col-span-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">نرخ پایبندی چرخه</span>
                  <div className="w-7 h-7 radius-control bg-success-subtle flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-success leading-none my-1">
                  {metrics.cycleAdherenceRate == null
                    ? '—'
                    : `${toPersianDigits(Math.round(metrics.cycleAdherenceRate * 100))}٪`}
                </div>
                <p className="text-xs text-role-secondary leading-tight text-start">
                  {metrics.eligibleDaysCount > 0
                    ? `${toPersianDigits(metrics.standardDaysCount)} روز استاندارد از ${toPersianDigits(metrics.eligibleDaysCount)} روز واجد شرایط`
                    : 'هنوز روز واجد شرایطی نیست'}
                </p>
              </Card>

              {/* Standard Days (Emerald) */}
              <Card layout="metric" className="flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">روزهای استاندارد</span>
                  <div className="w-7 h-7 radius-control bg-success-subtle flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-success leading-none my-1">
                  {toPersianDigits(metrics.standardDaysCount)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-xs text-role-secondary leading-tight text-start">
                  یک لغزش این شمار را صفر نمی‌کند
                </p>
              </Card>

              {/* «روز پیشرو» days (reward) */}
              <Card layout="metric" className="flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">روزهای پیشرو</span>
                  <div className="w-7 h-7 radius-control bg-reward-subtle flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4 text-reward" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-reward leading-none my-1">
                  {toPersianDigits(metrics.masteryDaysCount)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-xs text-role-secondary leading-tight text-start">
                  روز استاندارد + انجام مأموریت امروز
                </p>
              </Card>

              {/* Incomplete days (S2b: replaces debt counter) */}
              <Card layout="metric" className="flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">روزهای ناقص</span>
                  <div className="w-7 h-7 radius-control surface-z2 border-standard flex items-center justify-center shrink-0 text-role-secondary">
                    <AlertTriangle className="w-4 h-4 text-role-secondary" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-role-primary leading-none my-1">
                  {toPersianDigits(metrics.incompleteDaysCount)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-xs text-role-secondary leading-tight text-start">
                  ثبت واقعی زیر استاندارد
                </p>
              </Card>

              {/* Reviewed incomplete (violet) */}
              <Card layout="metric" className="flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">مرور‌شده</span>
                  <div className="w-7 h-7 radius-control bg-resolved-subtle border border-resolved-subtle flex items-center justify-center shrink-0 text-resolved">
                    <ShieldCheck className="w-4 h-4 text-resolved" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-resolved leading-none my-1">
                  {toPersianDigits(metrics.incompleteReviewedCount)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-xs text-role-secondary leading-tight text-start">
                  کالبدشکافی اختیاری بسته‌شده
                </p>
              </Card>

              {/* Secondary streak — calculation stays honest; display is not the primary index. */}
              <Card layout="metric" className="flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">زنجیرهٔ این چرخه</span>
                  <div className="w-7 h-7 radius-control bg-streak-subtle border border-streak-subtle flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4 text-streak" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-streak leading-none my-1">
                  {toPersianDigits(metrics.pureStreak)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-xs text-role-secondary leading-tight text-start">
                  فرعی؛ سقف دوره: {toPersianDigits(metrics.maxPureStreak)} روز
                  {metrics.returnAfterMissDays != null
                    ? ` · بازگشت پس از لغزش: ${toPersianDigits(metrics.returnAfterMissDays)} روز`
                    : ''}
                </p>
              </Card>

              {/* Unlogged */}
              <Card layout="metric" className="flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-role-secondary">ثبت‌نشده</span>
                  <div className="w-7 h-7 radius-control surface-z2 border-standard flex items-center justify-center shrink-0 text-role-muted">
                    <AlertOctagon className="w-4 h-4 text-role-muted" />
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-role-primary leading-none my-1">
                  {toPersianDigits(metrics.unloggedDaysCount)} <span className="text-xs text-role-muted font-normal">روز</span>
                </div>
                <p className="text-xs text-role-secondary leading-tight text-start">
                  بدون ردیف ثبت
                </p>
              </Card>
            </div>
            )}

            {/* Hall of Records & Benchmark Comparison (تالار رکوردها و معیارهای کلان) */}
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 radius-container surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
                    <Trophy className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-role-primary">
                      تالار رکوردها و قله‌های دیسیپلین
                    </h3>
                  </div>
                </div>
              </div>

              {/* 1→2→3 columns: avoid crushing Persian labels at tablet (768) */}
              <div className="grid grid-cols-1 @xl:grid-cols-3 gap-3 pt-1">
                {/* Record 1: All-Time Longest Streak (Tactical Orange/Flame) */}
                <Card nested className="space-y-2 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span className="text-xs text-role-secondary font-semibold leading-snug min-w-0 flex-1">
                      طولانی‌ترین زنجیره تاریخ
                    </span>
                    <div className="w-8 h-8 radius-control bg-streak-subtle border border-streak-subtle flex items-center justify-center shrink-0">
                      <Flame className="w-4 h-4 text-streak" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-3xl font-bold font-mono text-streak">
                      {toPersianDigits(allTimeMaxStreak)}
                    </span>
                    <span className="text-xs text-role-secondary font-mono">روز متوالی</span>
                  </div>
                  <div className="text-xs text-role-secondary flex items-center justify-between gap-2">
                    <span className="shrink-0">در چرخه فعلی:</span>
                    <span className="font-bold text-streak font-mono whitespace-nowrap">
                      {toPersianDigits(metrics.maxPureStreak)} روز
                    </span>
                  </div>
                </Card>

                {/* Record 2: Max Standard Days (Vitality Emerald) */}
                <Card nested className="space-y-2 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span className="text-xs text-role-secondary font-semibold leading-snug min-w-0 flex-1">
                      بیشترین روزهای استاندارد
                    </span>
                    <div className="w-8 h-8 radius-control bg-success-subtle border border-success-subtle flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-3xl font-bold font-mono text-success">
                      {toPersianDigits(allTimeMaxStandardDays)}
                    </span>
                    <span className="text-xs text-role-secondary font-mono">روز (۴/۴ پایه)</span>
                  </div>
                  <div className="text-xs text-role-secondary flex items-center justify-between gap-2">
                    <span className="shrink-0">در چرخه فعلی:</span>
                    <span className="font-bold text-success font-mono whitespace-nowrap">
                      {toPersianDigits(metrics.standardDaysCount)} روز
                    </span>
                  </div>
                </Card>

                {/* Record 3: Most «روز پیشرو» days (reward) */}
                <Card nested className="space-y-2 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span className="text-xs text-role-secondary font-semibold leading-snug min-w-0 flex-1">
                      بیشترین روز پیشرو
                    </span>
                    <div className="w-8 h-8 radius-control bg-reward-subtle border border-reward-subtle flex items-center justify-center shrink-0">
                      <Award className="w-4 h-4 text-reward" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-3xl font-bold font-mono text-reward">
                      {toPersianDigits(allTimeMaxMasteryDays)}
                    </span>
                    <span className="text-xs text-role-secondary font-mono">روز پیشرو</span>
                  </div>
                  <div className="text-xs text-role-secondary flex items-center justify-between gap-2">
                    <span className="shrink-0">در چرخه فعلی:</span>
                    <span className="font-bold text-reward font-mono whitespace-nowrap">
                      {toPersianDigits(metrics.masteryDaysCount)} روز
                    </span>
                  </div>
                </Card>
              </div>
            </Card>
          </motion.div>
  );
};
