import { Card } from '../../../design-system';
import React from 'react';
import { Activity, BarChart3 } from 'lucide-react';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import type { DisciplineKpis } from '../../../../shared/types';

export interface AdminDisciplineKpisPanelProps {
  kpis: DisciplineKpis | null;
  loading?: boolean;
  error?: string | null;
}

function formatRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) return '—';
  return toPersianDigits((rate * 100).toFixed(1)) + '٪';
}

function formatNumber(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return toPersianDigits(Number(value.toFixed(digits)));
}

function KpiRow({
  label,
  primary,
  n,
  hint,
}: {
  label: string;
  primary: string;
  n: number;
  hint?: string;
}) {
  return (
    <div className="surface-z2 radius-control p-3 space-y-1">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-bold text-role-primary leading-relaxed text-start">{label}</span>
        <span className="font-mono font-bold text-sm text-role-primary whitespace-nowrap shrink-0">
          {primary}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-role-muted">
        <span className="select-none pointer-events-none">n = {toPersianDigits(n)}</span>
        {hint ? <span className="text-role-secondary text-end">{hint}</span> : null}
      </div>
    </div>
  );
}

/**
 * Discipline-loop KPIs inside the existing analytics tab (S5).
 * Neutral zinc chrome; no semantic color for static section header.
 */
export const AdminDisciplineKpisPanel: React.FC<AdminDisciplineKpisPanelProps> = ({
  kpis,
  loading = false,
  error = null,
}) => {
  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-role-secondary" aria-hidden="true" />
          <h3 className="font-bold text-sm text-role-primary">
            شاخص‌های حلقهٔ انضباط (جداول + رویداد)
          </h3>
        </div>
        <span className="text-xs text-role-muted select-none pointer-events-none whitespace-nowrap">
          {kpis ? `منطقهٔ زمانی ${kpis.timezone}` : '—'}
        </span>
      </div>

      {loading ? (
        <p className="text-xs text-role-secondary leading-relaxed text-start">در حال محاسبه…</p>
      ) : null}

      {error ? (
        <p className="text-xs text-danger leading-relaxed text-start">{error}</p>
      ) : null}

      {!loading && !error && !kpis ? (
        <div className="surface-z2 radius-control p-4 text-center space-y-1">
          <BarChart3 className="w-6 h-6 text-role-muted mx-auto" aria-hidden="true" />
          <p className="text-xs text-role-muted leading-relaxed">هنوز دادهٔ حلقه برای این بازه نیست.</p>
        </div>
      ) : null}

      {kpis ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <KpiRow
              label="زمان تا اولین تیک"
              primary={`${formatNumber(kpis.time_to_first_tick.value)} ساعت`}
              n={kpis.time_to_first_tick.n}
              hint="میانه"
            />
            <KpiRow
              label="تیک در ۷ روز اول"
              primary={formatNumber(kpis.ticks_in_first_7_days.value)}
              n={kpis.ticks_in_first_7_days.n}
              hint="میانهٔ تیک"
            />
            <KpiRow
              label="بازگشت ۴۸س پس از لغزش"
              primary={formatRate(kpis.return_48h_after_miss.value)}
              n={kpis.return_48h_after_miss.n}
            />
            <KpiRow
              label="اهداف به ازای کاربر فعال هدف"
              primary={formatNumber(kpis.goals_per_active_user.value)}
              n={kpis.goals_per_active_user.n}
              hint="میانگین"
            />
            <KpiRow
              label="عادت به ازای هدف"
              primary={formatNumber(kpis.habits_per_goal.value)}
              n={kpis.habits_per_goal.n}
              hint="میانه"
            />
            <KpiRow
              label="نرخ هدف با والد"
              primary={formatRate(kpis.goal_with_parent_rate.value)}
              n={kpis.goal_with_parent_rate.n}
            />
            <KpiRow
              label="بانک در برابر سفارشی"
              primary={
                kpis.bank_vs_custom_ratio.bankShare === null
                  ? '—'
                  : `${toPersianDigits(kpis.bank_vs_custom_ratio.bank)} / ${toPersianDigits(
                      kpis.bank_vs_custom_ratio.custom
                    )}`
              }
              n={kpis.bank_vs_custom_ratio.n}
              hint={
                kpis.bank_vs_custom_ratio.bankShare === null
                  ? undefined
                  : `سهم بانک ${formatRate(kpis.bank_vs_custom_ratio.bankShare)}`
              }
            />
            <KpiRow
              label="تیک خانه در برابر هدف"
              primary={`${toPersianDigits(kpis.goal_habit_vs_home_habit_tick_counts.homeTicks)} / ${toPersianDigits(
                kpis.goal_habit_vs_home_habit_tick_counts.goalTicks
              )}`}
              n={kpis.goal_habit_vs_home_habit_tick_counts.n}
              hint="خانه / هدف"
            />
            <KpiRow
              label="خرید تا ۱۴ روز پس از ماه رایگان"
              primary={formatRate(kpis.pass_convert_14d.value)}
              n={kpis.pass_convert_14d.n}
            />
            <KpiRow
              label="باز کردن ماه دوم"
              primary={formatRate(kpis.month_two_open.value)}
              n={kpis.month_two_open.n}
              hint="از ماه رایگان تمام‌شده"
            />
            <KpiRow
              label="ثبت در هفتهٔ اول ماه دوم"
              primary={formatRate(kpis.month_two_first_log.value)}
              n={kpis.month_two_first_log.n}
              hint="از ماه دوم بازشده"
            />
            <KpiRow
              label="تمدید تا ۱۴ روز پس از پایان گذرنامه"
              primary={formatRate(kpis.pass_renew_14d.value)}
              n={kpis.pass_renew_14d.n}
              hint="حداقل"
            />
          </div>

          <div className="surface-z2 radius-control p-3 space-y-2">
            <p className="text-xs font-bold text-role-primary">مرور تصمیم‌گرفته در برابر نمایش‌داده‌شده</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-role-secondary">هفتگی</span>
                <span className="font-mono text-role-primary whitespace-nowrap">
                  {toPersianDigits(kpis.review_decided_vs_shown.weekly.decided)}/
                  {toPersianDigits(kpis.review_decided_vs_shown.weekly.shown)} (
                  {formatRate(kpis.review_decided_vs_shown.weekly.rate)})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-role-secondary">ماهانه</span>
                <span className="font-mono text-role-primary whitespace-nowrap">
                  {toPersianDigits(kpis.review_decided_vs_shown.monthly.decided)}/
                  {toPersianDigits(kpis.review_decided_vs_shown.monthly.shown)} (
                  {formatRate(kpis.review_decided_vs_shown.monthly.rate)})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-role-secondary">پایان هدف</span>
                <span className="font-mono text-role-primary whitespace-nowrap">
                  {toPersianDigits(kpis.review_decided_vs_shown.goal_end.decided)}/
                  {toPersianDigits(kpis.review_decided_vs_shown.goal_end.shown)} (
                  {formatRate(kpis.review_decided_vs_shown.goal_end.rate)})
                </span>
              </div>
            </div>
          </div>

          <div className="surface-z2 radius-control p-3 space-y-2">
            <p className="text-xs font-bold text-role-primary">ترکیب بازیابی ثبت‌نشده</p>
            <div className="flex flex-wrap gap-3 text-xs text-role-secondary">
              <span>
                edited {toPersianDigits(kpis.unlogged_resolution_mix.edited)}
              </span>
              <span>
                absent {toPersianDigits(kpis.unlogged_resolution_mix.absent)}
              </span>
              <span>
                later {toPersianDigits(kpis.unlogged_resolution_mix.later)}
              </span>
              <span className="text-role-muted">
                n = {toPersianDigits(kpis.unlogged_resolution_mix.n)}
              </span>
            </div>
          </div>

          {kpis.dimension_distribution.length > 0 ? (
            <div className="surface-z2 radius-control p-3 space-y-2">
              <p className="text-xs font-bold text-role-primary">توزیع بُعد</p>
              <div className="flex flex-wrap gap-2">
                {kpis.dimension_distribution.map((d) => (
                  <span
                    key={d.key}
                    className="text-xs text-role-secondary border-standard radius-control-sm px-2 py-1 select-none pointer-events-none whitespace-nowrap"
                  >
                    {d.key}: {toPersianDigits(d.count)}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="surface-z2 radius-control p-3 space-y-2">
            <p className="text-xs font-bold text-role-primary">تیک بر اساس ساعت ({kpis.timezone})</p>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
              {kpis.ticks_by_hour_bucket
                .filter((b) => b.n > 0)
                .map((b) => (
                  <div
                    key={b.hour}
                    className="text-center text-xs surface-z0 radius-control-sm px-1 py-2 select-none pointer-events-none"
                    title={`خانه ${b.home} · هدف ${b.goal}`}
                  >
                    <div className="font-mono text-role-primary">{toPersianDigits(b.hour)}</div>
                    <div className="text-role-muted">{toPersianDigits(b.n)}</div>
                  </div>
                ))}
              {kpis.ticks_by_hour_bucket.every((b) => b.n === 0) ? (
                <span className="text-xs text-role-muted col-span-full">بدون تیک در این بازه</span>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
};
