import { holdsPass, passEndsAt } from '../adminPass';
import React from 'react';
import { AdminUserItem, AdminOverviewStats, DisciplineKpis } from '../../../../shared/types';
import { toPersianDigits, formatPersianToman } from '../../../../shared/utils/numberUtils';
import { TrendCurvedChart, AnalyticsBucket } from '../../../shared/components/charts/TrendCurvedChart';
import {
  TrendingUp,
  FileSpreadsheet,
  Copy,
  Check,
  Filter,
  Flame,
  Target,
  Activity,
  BarChart3,
  Layers,
  PieChart,
  AlertCircle,
  CreditCard,
} from 'lucide-react';
import { soundFX } from '../../../utils/audioEffects';
import { AdminDisciplineKpisPanel } from './AdminDisciplineKpisPanel';

import { Button, Card, OptionButton, EmptyState } from '../../../design-system';
export type AnalyticsTimeRange = '7d' | '30d' | '90d' | '1y' | 'all';

export interface MacroAnalytics {
  windowSignups: number;
  windowPassBuyers: number;
  windowConversionRate: number;
  windowRevenue: number;
  windowAOV: number;
  windowActiveUsers: number;
  buckets: AnalyticsBucket[];
  maxBucketVolume: number;
}

export interface CohortBucket {
  count: number;
  activeRate: number;
  passCount: number;
}

export interface CohortData {
  newbies: CohortBucket;
  settled: CohortBucket;
  veterans: CohortBucket;
}

export interface AdminAnalyticsTabProps {
  stats: AdminOverviewStats | null;
  users: AdminUserItem[];
  analyticsTimeRange: AnalyticsTimeRange;
  setAnalyticsTimeRange: (range: AnalyticsTimeRange) => void;
  macroAnalytics: MacroAnalytics;
  cohortData: CohortData;
  isCopiedReport: boolean;
  handleCopyExecutiveSummary: () => void;
  handleExportComprehensiveCSV: (type: 'users' | 'subscriptions') => void;
  disciplineKpis?: DisciplineKpis | null;
  disciplineKpisLoading?: boolean;
  disciplineKpisError?: string | null;
}

export const AdminAnalyticsTab: React.FC<AdminAnalyticsTabProps> = ({
  stats,
  users,
  analyticsTimeRange,
  setAnalyticsTimeRange,
  macroAnalytics,
  cohortData,
  isCopiedReport,
  handleCopyExecutiveSummary,
  handleExportComprehensiveCSV,
  disciplineKpis = null,
  disciplineKpisLoading = false,
  disciplineKpisError = null,
}) => (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Executive Growth & Revenue Banner */}
            <Card className="space-y-4">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="ds-section-icon">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-sm text-role-primary">
                      دیدگاه کلان رشد، سلامت محصول و درآمد
                    </h2>
                    <p className="text-xs text-role-secondary mt-0.5">
                      رصد بازه‌های زمانی، مقایسه همزمان روند جذب و خرید گذرنامه، و سلامت ماندگاری جنگجویان
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary"
                    type="button"
                    onClick={() => handleExportComprehensiveCSV('users')}
                    title="دانلود فایل اکسل کامل دیتابیس کاربران و رکوردها"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-role-secondary" />
                    <span>خروجی اکسل کاربران</span>
                  </Button>

                  <Button variant="secondary"
                    type="button"
                    onClick={() => handleExportComprehensiveCSV('subscriptions')}
                    title="دانلود فایل اکسل تراکنش‌های مالی و درگاه بانکی"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-role-secondary" />
                    <span>خروجی مالی</span>
                  </Button>

                  <Button variant="secondary"
                    type="button"
                    onClick={handleCopyExecutiveSummary}
                  >
                    {isCopiedReport ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-success" />
                        <span className="text-success">گزارش کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-role-secondary" />
                        <span>کپی گزارش خلاصه</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Macro Timeframe Selector Toolbar - Seamless Sub-surface */}
              <div className="surface-z2 radius-control p-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-role-primary flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-role-secondary" />
                    <span>انتخاب بازه کلان:</span>
                  </span>
                  <div className="inline-flex surface-z0 radius-control p-0.5 border-standard">
                    {[
                      { id: '7d', label: '۷ روز' },
                      { id: '30d', label: '۳۰ روز' },
                      { id: '90d', label: '۹۰ روز (فصل)' },
                      { id: '1y', label: '۱ سال' },
                      { id: 'all', label: 'کل تاریخچه' }
                    ].map(t => (
                      <OptionButton layout="tab"
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setAnalyticsTimeRange(t.id as any);
                          soundFX.playCheck();
                        }}
                        aria-pressed={analyticsTimeRange === t.id}
                      >
                        {t.label}
                      </OptionButton>
                    ))}
                  </div>
                </div>

                <div className="text-xs text-role-muted flex items-center gap-2">
                  <span>وضعیت فیلتر:</span>
                  <span className="text-role-primary font-bold">
                    {analyticsTimeRange === '7d' && '۷ روز گذشته تا امروز'}
                    {analyticsTimeRange === '30d' && '۳۰ روز اخیر (یک ماهه)'}
                    {analyticsTimeRange === '90d' && '۳ ماهه فصلی اخیر'}
                    {analyticsTimeRange === '1y' && 'یک سال اخیر'}
                    {analyticsTimeRange === 'all' && 'تمام دوران پایگاه داده'}
                  </span>
                </div>
              </div>
            </Card>

            {users.length === 0 ? (
              <EmptyState icon={<BarChart3 />} title="هنوز داده‌ای برای تحلیل نیست" description="پس از ثبت‌نام یا همگام‌سازی کاربران، قیف تبدیل و روند رشد اینجا ظاهر می‌شود." />
            ) : (
            <>
            {/* Continuous Spline Curved Area Chart: Replaces Old Rectangular Bar Chart & wireframe boxes */}
            <TrendCurvedChart
              buckets={macroAnalytics.buckets}
              windowSignups={macroAnalytics.windowSignups}
              windowPassBuyers={macroAnalytics.windowPassBuyers}
              windowConversionRate={macroAnalytics.windowConversionRate}
              windowRevenue={macroAnalytics.windowRevenue}
              windowActiveUsers={macroAnalytics.windowActiveUsers}
              windowAOV={macroAnalytics.windowAOV}
              timeRangeLabel={
                analyticsTimeRange === '7d' ? '۷ روز اخیر' :
                analyticsTimeRange === '30d' ? '۳۰ روز اخیر' :
                analyticsTimeRange === '90d' ? '۳ ماه اخیر' :
                analyticsTimeRange === '1y' ? '۱ سال اخیر' : 'تمام دوران'
              }
            />

            {/* Funnel & Cohorts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Conversion Funnel */}
              <Card className="flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-role-secondary" />
                    <h3 className="font-bold text-sm text-role-primary">قیف تبدیل جامع کاربران</h3>
                  </div>
                  <span className="text-xs text-role-secondary">کل تاریخچه</span>
                </div>

                <div className="space-y-4 my-2">
                  {/* Step 1: All Signups */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-role-primary font-semibold">۱. ثبت‌نام اولیه</span>
                      <span className="font-mono font-bold text-role-primary">{toPersianDigits(users.length)} (۱۰۰٪)</span>
                    </div>
                    <div className="w-full h-2 surface-z2 radius-control overflow-hidden">
                      <div className="h-full bg-text-muted w-full" />
                    </div>
                  </div>

                  {/* Step 2: Engaged */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-role-primary font-semibold">۲. شروع نبرد و ثبت رکورد روزانه</span>
                      <span className="font-mono font-bold text-role-primary">
                        {toPersianDigits(users.filter(u => (u.logsCount || 0) > 0).length)} (
                        {toPersianDigits(
                          users.length > 0
                            ? Math.round((users.filter(u => (u.logsCount || 0) > 0).length / users.length) * 100)
                            : 0
                        )}٪)
                      </span>
                    </div>
                    <div className="w-full h-2 surface-z2 radius-control overflow-hidden">
                      <div
                        className="h-full w-full origin-right bg-text-muted transition-transform duration-[var(--duration-slow)] motion-reduce:transition-none"
                        style={{
                          transform: `scaleX(${
                            users.length > 0
                              ? Math.max(0, Math.min(1, users.filter(u => (u.logsCount || 0) > 0).length / users.length))
                              : 0
                          })`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Step 3: pass purchased */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-role-primary font-semibold">۳. خرید گذرنامهٔ فصل</span>
                      <span className="font-mono font-bold text-reward">
                        {toPersianDigits(users.filter(u => holdsPass(u)).length)} (
                        {toPersianDigits(
                          users.length > 0
                            ? ((users.filter(u => holdsPass(u)).length / users.length) * 100).toFixed(1)
                            : 0
                        )}٪)
                      </span>
                    </div>
                    <div className="w-full h-2 surface-z2 radius-control overflow-hidden">
                      <div
                        className="h-full w-full origin-right bg-reward-bold transition-transform duration-[var(--duration-slow)] motion-reduce:transition-none"
                        style={{
                          transform: `scaleX(${
                            users.length > 0
                              ? Math.max(0, Math.min(1, users.filter(u => holdsPass(u)).length / users.length))
                              : 0
                          })`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="surface-z2 radius-control p-3 text-xs text-role-secondary flex items-center justify-between">
                  <span>کل درآمد انباشته:</span>
                  <span className="font-bold text-role-primary font-mono">
                    {formatPersianToman(stats?.totalRevenueToman || 0)}
                  </span>
                </div>
              </Card>

              {/* Cohort Lifecycle & Retention */}
              <Card className="flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-role-secondary" />
                    <h3 className="font-bold text-sm text-role-primary">
                      دسته‌بندی چرخه عمر کاربران
                    </h3>
                  </div>
                  <span className="text-xs text-role-secondary">پایداری و بقا</span>
                </div>

                <div className="space-y-3 my-2">
                  {/* Newbies */}
                  <div className="surface-z2 radius-control p-3 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-role-primary block">
                        تازه پیوسته (کمتر از ۷ روز)
                      </span>
                      <span className="text-xs text-role-secondary">
                        {toPersianDigits(cohortData.newbies.count)} کاربر ({toPersianDigits(cohortData.newbies.passCount)} گذرنامه)
                      </span>
                    </div>
                    <div className="text-end">
                      <span className="text-xs font-bold font-mono text-role-primary">
                        {toPersianDigits(cohortData.newbies.activeRate)}٪ فعال
                      </span>
                    </div>
                  </div>

                  {/* Settled */}
                  <div className="surface-z2 radius-control p-3 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-role-primary block">
                        مستقر در نبرد (۷ تا ۳۰ روز)
                      </span>
                      <span className="text-xs text-role-secondary">
                        {toPersianDigits(cohortData.settled.count)} کاربر ({toPersianDigits(cohortData.settled.passCount)} گذرنامه)
                      </span>
                    </div>
                    <div className="text-end">
                      <span className="text-xs font-bold font-mono text-role-primary">
                        {toPersianDigits(cohortData.settled.activeRate)}٪ فعال
                      </span>
                    </div>
                  </div>

                  {/* Veterans */}
                  <div className="surface-z2 radius-control p-3 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-role-primary block">
                        کهنه‌سربازان بوشیدو (بیش از ۳۰ روز)
                      </span>
                      <span className="text-xs text-role-secondary">
                        {toPersianDigits(cohortData.veterans.count)} کاربر ({toPersianDigits(cohortData.veterans.passCount)} گذرنامه)
                      </span>
                    </div>
                    <div className="text-end">
                      <span className="text-xs font-bold font-mono text-role-primary">
                        {toPersianDigits(cohortData.veterans.activeRate)}٪ فعال
                      </span>
                    </div>
                  </div>
                </div>

                <div className="surface-z2 radius-control p-3 text-xs text-role-secondary flex items-center justify-between">
                  <span>شاخص سلامت چسبندگی محصول:</span>
                  <span className="font-bold text-role-primary font-mono">
                    {toPersianDigits(
                      users.length > 0 
                        ? Math.round((users.filter(u => (u.logsCount || 0) >= 3).length / users.length) * 100)
                        : 0
                    )}٪ دارای عادت پایدار (۳+ روز)
                  </span>
                </div>
              </Card>
            </div>

            <AdminDisciplineKpisPanel
              kpis={disciplineKpis}
              loading={disciplineKpisLoading}
              error={disciplineKpisError}
            />

            {/* Retention & Product Health Indicators */}
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-role-secondary" />
                  <h3 className="font-bold text-sm text-role-primary">
                    شاخص‌های ماندگاری و پیشگیری از ریزش
                  </h3>
                </div>
                <span className="text-xs text-role-secondary">پایش وفاداری به نبرد روزانه</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Active Fighters Ratio */}
                <div className="surface-z2 radius-control p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-bold text-role-primary">
                    <span>جنگجویان فعال</span>
                    <Flame className="w-4 h-4 text-role-muted" />
                  </div>
                  <div className="mt-2">
                    <span className="text-xl font-bold text-role-primary font-mono">
                      {toPersianDigits(users.filter(u => (u.logsCount || 0) > 0).length)}
                    </span>
                    <span className="text-xs text-role-muted ms-1">کاربر فعال</span>
                    <p className="text-xs text-role-secondary mt-0.5">
                      {toPersianDigits(
                        (users.length > 0
                          ? ((users.filter(u => (u.logsCount || 0) > 0).length / users.length) * 100).toFixed(0)
                          : '۰')
                      )}٪ از کل ثبت‌نام‌شدگان
                    </p>
                  </div>
                </div>

                {/* Cycle Completion Health */}
                <div className="surface-z2 radius-control p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-bold text-role-primary">
                    <span>نرخ استمرار چرخه‌ها</span>
                    <Target className="w-4 h-4 text-role-secondary" aria-hidden="true" />
                  </div>
                  <div className="mt-2">
                    <span className="text-xl font-bold text-role-primary font-mono">
                      {toPersianDigits(stats?.activeCycles ?? users.reduce((acc, u) => acc + (u.cyclesCount || 0), 0))}
                    </span>
                    <span className="text-xs text-role-secondary ms-1">چرخه نبرد</span>
                    <p className="text-xs text-role-secondary mt-0.5">پایگاه تعهدات جنگجویان</p>
                  </div>
                </div>

                {/* Churn Risk */}
                <div className="surface-z2 radius-control p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-bold text-role-primary">
                    <span>کاربران راکد</span>
                    <AlertCircle className="w-4 h-4 text-danger" />
                  </div>
                  <div className="mt-2">
                    <span className="text-xl font-bold text-danger font-mono">
                      {toPersianDigits(users.filter(u => (u.logsCount || 0) === 0).length)}
                    </span>
                    <span className="text-xs text-danger ms-1">نیازمند تشویق</span>
                    <p className="text-xs text-role-secondary mt-0.5">بدون ثبت رکورد اولیه نبرد</p>
                  </div>
                </div>
              </div>
            </Card>
            </>
            )}
          </div>
);
