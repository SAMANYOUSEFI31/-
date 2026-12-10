import React from 'react';
import { AdminUserItem, AdminOverviewStats, DisciplineKpis } from '../../../types';
import { toPersianDigits, formatPersianToman } from '../../../shared/utils/numberUtils';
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

export type AnalyticsTimeRange = '7d' | '30d' | '90d' | '1y' | 'all';

export interface MacroAnalytics {
  windowSignups: number;
  windowVips: number;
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
  vipCount: number;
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
            <div className="surface-z1 border-standard radius-card p-4 sm:p-5 shadow-subtle space-y-4">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 radius-component surface-z2 border-standard flex items-center justify-center text-role-primary shrink-0">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-black text-sm text-role-primary">
                      دیدگاه کلان رشد، سلامت محصول و درآمد
                    </h2>
                    <p className="text-xs text-role-secondary mt-0.5">
                      رصد بازه‌های زمانی، مقایسه همزمان روند جذب و تبدیل به VIP، و سلامت ماندگاری جنگجویان
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportComprehensiveCSV('users')}
                    className="surface-z2 hover:bg-surface-elevated text-role-primary border-standard text-xs font-bold px-3 py-1.5 radius-component flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="دانلود فایل اکسل کامل دیتابیس کاربران و رکوردها"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-role-secondary" />
                    <span>خروجی اکسل کاربران</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportComprehensiveCSV('subscriptions')}
                    className="surface-z2 hover:bg-surface-elevated text-role-primary border-standard text-xs font-bold px-3 py-1.5 radius-component flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="دانلود فایل اکسل تراکنش‌های مالی و درگاه بانکی"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-role-secondary" />
                    <span>خروجی مالی</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyExecutiveSummary}
                    className="surface-z2 hover:bg-surface-elevated text-role-primary border-standard text-xs font-bold px-3 py-1.5 radius-component flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isCopiedReport ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald" />
                        <span className="text-emerald">گزارش کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-role-secondary" />
                        <span>کپی گزارش خلاصه</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Macro Timeframe Selector Toolbar - Seamless Sub-surface */}
              <div className="surface-z2 radius-component p-2.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-role-primary flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-role-secondary" />
                    <span>انتخاب بازه کلان:</span>
                  </span>
                  <div className="inline-flex surface-z0 radius-component p-0.5 border border-standard/40">
                    {[
                      { id: '7d', label: '۷ روز' },
                      { id: '30d', label: '۳۰ روز' },
                      { id: '90d', label: '۹۰ روز (فصل)' },
                      { id: '1y', label: '۱ سال' },
                      { id: 'all', label: 'کل تاریخچه' }
                    ].map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setAnalyticsTimeRange(t.id as any);
                          soundFX.playCheck();
                        }}
                        className={`px-2.5 py-1 text-xs font-bold radius-component transition-colors cursor-pointer ${
                          analyticsTimeRange === t.id
                            ? 'btn-contract-secondary text-role-primary shadow-subtle'
                            : 'btn-contract-ghost text-role-secondary hover:text-role-primary'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-micro text-role-muted flex items-center gap-2">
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
            </div>

            {users.length === 0 ? (
              <div className="surface-z1 border border-dashed border-standard radius-card p-8 text-center space-y-2">
                <BarChart3 className="w-8 h-8 text-role-muted mx-auto" aria-hidden="true" />
                <h3 className="font-bold text-sm text-role-primary">هنوز داده‌ای برای تحلیل نیست</h3>
                <p className="text-xs text-role-muted leading-relaxed max-w-md mx-auto">
                  پس از ثبت‌نام یا همگام‌سازی کاربران، قیف تبدیل و روند رشد اینجا ظاهر می‌شود.
                </p>
              </div>
            ) : (
            <>
            {/* Continuous Spline Curved Area Chart: Replaces Old Rectangular Bar Chart & wireframe boxes */}
            <TrendCurvedChart
              buckets={macroAnalytics.buckets}
              windowSignups={macroAnalytics.windowSignups}
              windowVips={macroAnalytics.windowVips}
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
              <div className="surface-z1 border-standard radius-card p-4 sm:p-5 flex flex-col justify-between shadow-subtle space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-role-secondary" />
                    <h3 className="font-bold text-xs sm:text-sm text-role-primary">قیف تبدیل جامع کاربران</h3>
                  </div>
                  <span className="text-micro text-role-secondary">کل تاریخچه</span>
                </div>

                <div className="space-y-3.5 my-2">
                  {/* Step 1: All Signups */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-role-primary font-medium">۱. ثبت‌نام اولیه</span>
                      <span className="font-mono font-bold text-role-primary">{toPersianDigits(users.length)} (۱۰۰٪)</span>
                    </div>
                    <div className="w-full h-2 surface-z2 radius-component overflow-hidden">
                      <div className="h-full bg-role-secondary w-full" />
                    </div>
                  </div>

                  {/* Step 2: Engaged */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-role-primary font-medium">۲. شروع نبرد و ثبت رکورد روزانه</span>
                      <span className="font-mono font-bold text-orange">
                        {toPersianDigits(users.filter(u => (u.logsCount || 0) > 0).length)} (
                        {toPersianDigits(
                          users.length > 0
                            ? Math.round((users.filter(u => (u.logsCount || 0) > 0).length / users.length) * 100)
                            : 0
                        )}٪)
                      </span>
                    </div>
                    <div className="w-full h-2 surface-z2 radius-component overflow-hidden">
                      <div
                        className="h-full w-full origin-right bg-orange transition-transform duration-[var(--duration-slow)] motion-reduce:transition-none"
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

                  {/* Step 3: VIP Paid */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-role-primary font-medium">۳. ارتقا به عضویت سامورایی VIP</span>
                      <span className="font-mono font-bold text-amber">
                        {toPersianDigits(users.filter(u => u.isVip).length)} (
                        {toPersianDigits(
                          users.length > 0
                            ? ((users.filter(u => u.isVip).length / users.length) * 100).toFixed(1)
                            : 0
                        )}٪)
                      </span>
                    </div>
                    <div className="w-full h-2 surface-z2 radius-component overflow-hidden">
                      <div
                        className="h-full w-full origin-right bg-amber transition-transform duration-[var(--duration-slow)] motion-reduce:transition-none"
                        style={{
                          transform: `scaleX(${
                            users.length > 0
                              ? Math.max(0, Math.min(1, users.filter(u => u.isVip).length / users.length))
                              : 0
                          })`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="surface-z2 radius-component p-3 text-micro text-role-secondary flex items-center justify-between">
                  <span>کل درآمد انباشته:</span>
                  <span className="font-bold text-emerald font-mono">
                    {formatPersianToman(stats?.totalRevenueToman || 0)}
                  </span>
                </div>
              </div>

              {/* Cohort Lifecycle & Retention */}
              <div className="surface-z1 border-standard radius-card p-4 sm:p-5 flex flex-col justify-between shadow-subtle space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-role-secondary" />
                    <h3 className="font-bold text-xs sm:text-sm text-role-primary">
                      دسته‌بندی چرخه عمر کاربران
                    </h3>
                  </div>
                  <span className="text-micro text-role-secondary">پایداری و بقا</span>
                </div>

                <div className="space-y-3 my-2">
                  {/* Newbies */}
                  <div className="surface-z2 radius-component p-3 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-role-primary block">
                        تازه پیوسته (کمتر از ۷ روز)
                      </span>
                      <span className="text-micro text-role-secondary">
                        {toPersianDigits(cohortData.newbies.count)} کاربر ({toPersianDigits(cohortData.newbies.vipCount)} VIP)
                      </span>
                    </div>
                    <div className="text-left">
                      <span className="text-xs font-bold font-mono text-emerald">
                        {toPersianDigits(cohortData.newbies.activeRate)}٪ فعال
                      </span>
                    </div>
                  </div>

                  {/* Settled */}
                  <div className="surface-z2 radius-component p-3 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-role-primary block">
                        مستقر در نبرد (۷ تا ۳۰ روز)
                      </span>
                      <span className="text-micro text-role-secondary">
                        {toPersianDigits(cohortData.settled.count)} کاربر ({toPersianDigits(cohortData.settled.vipCount)} VIP)
                      </span>
                    </div>
                    <div className="text-left">
                      <span className="text-xs font-bold font-mono text-role-primary">
                        {toPersianDigits(cohortData.settled.activeRate)}٪ فعال
                      </span>
                    </div>
                  </div>

                  {/* Veterans */}
                  <div className="surface-z2 radius-component p-3 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-role-primary block">
                        کهنه‌سربازان بوشیدو (بیش از ۳۰ روز)
                      </span>
                      <span className="text-micro text-role-secondary">
                        {toPersianDigits(cohortData.veterans.count)} کاربر ({toPersianDigits(cohortData.veterans.vipCount)} VIP)
                      </span>
                    </div>
                    <div className="text-left">
                      <span className="text-xs font-bold font-mono text-role-primary">
                        {toPersianDigits(cohortData.veterans.activeRate)}٪ فعال
                      </span>
                    </div>
                  </div>
                </div>

                <div className="surface-z2 radius-component p-3 text-micro text-role-secondary flex items-center justify-between">
                  <span>شاخص سلامت چسبندگی محصول:</span>
                  <span className="font-bold text-role-primary font-mono">
                    {toPersianDigits(
                      users.length > 0 
                        ? Math.round((users.filter(u => (u.logsCount || 0) >= 3).length / users.length) * 100)
                        : 0
                    )}٪ دارای عادت پایدار (۳+ روز)
                  </span>
                </div>
              </div>
            </div>

            <AdminDisciplineKpisPanel
              kpis={disciplineKpis}
              loading={disciplineKpisLoading}
              error={disciplineKpisError}
            />

            {/* Retention & Product Health Indicators */}
            <div className="surface-z1 border-standard radius-card p-4 sm:p-5 shadow-subtle space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-role-secondary" />
                  <h3 className="font-bold text-xs sm:text-sm text-role-primary">
                    شاخص‌های ماندگاری و پیشگیری از ریزش
                  </h3>
                </div>
                <span className="text-micro text-role-secondary">پایش وفاداری به نبرد روزانه</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Active Fighters Ratio */}
                <div className="surface-z2 radius-component p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-bold text-role-primary">
                    <span>جنگجویان فعال</span>
                    <Flame className="w-4 h-4 text-orange" />
                  </div>
                  <div className="mt-2.5">
                    <span className="text-xl font-black text-role-primary font-mono">
                      {toPersianDigits(users.filter(u => (u.logsCount || 0) > 0).length)}
                    </span>
                    <span className="text-xs text-role-muted mr-1">کاربر فعال</span>
                    <p className="text-micro text-role-secondary mt-0.5">
                      {toPersianDigits(
                        (users.length > 0
                          ? ((users.filter(u => (u.logsCount || 0) > 0).length / users.length) * 100).toFixed(0)
                          : '۰')
                      )}٪ از کل ثبت‌نام‌شدگان
                    </p>
                  </div>
                </div>

                {/* Cycle Completion Health */}
                <div className="surface-z2 radius-component p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-bold text-role-primary">
                    <span>نرخ استمرار چرخه‌ها</span>
                    <Target className="w-4 h-4 text-emerald" />
                  </div>
                  <div className="mt-2.5">
                    <span className="text-xl font-black text-emerald font-mono">
                      {toPersianDigits(stats?.totalCycles ?? users.reduce((acc, u) => acc + (u.cyclesCount || 0), 0))}
                    </span>
                    <span className="text-xs text-emerald mr-1">چرخه نبرد</span>
                    <p className="text-micro text-role-secondary mt-0.5">پایگاه تعهدات جنگجویان</p>
                  </div>
                </div>

                {/* Churn Risk */}
                <div className="surface-z2 radius-component p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-bold text-role-primary">
                    <span>کاربران راکد</span>
                    <AlertCircle className="w-4 h-4 text-alert" />
                  </div>
                  <div className="mt-2.5">
                    <span className="text-xl font-black text-alert font-mono">
                      {toPersianDigits(users.filter(u => (u.logsCount || 0) === 0).length)}
                    </span>
                    <span className="text-xs text-alert mr-1">نیازمند تشویق</span>
                    <p className="text-micro text-role-secondary mt-0.5">بدون ثبت رکورد اولیه نبرد</p>
                  </div>
                </div>
              </div>
            </div>
            </>
            )}
          </div>
);
