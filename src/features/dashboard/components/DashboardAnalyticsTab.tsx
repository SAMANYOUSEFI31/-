import { Card, Badge } from '../../../design-system';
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

export interface DashboardAnalyticsTabProps {
  [key: string]: any;
}

export const DashboardAnalyticsTab: React.FC<DashboardAnalyticsTabProps> = (props) => {
  const {
    currentCycle,
    logs,
    metrics,
    navDirection
  } = props;

  return (
          <motion.div
            key="analytics"
            initial={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? -16 : 16) : 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? 16 : -16) : 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
            className="space-y-4"
          >
            {/* Habit Fidelity Matrix (ماتریس وفاداری به ارکان دیسیپلین) */}
            <Suspense fallback={<ChartLoadingFallback type="matrix" title="در حال بارگذاری ماتریس وفاداری..." subtitle="محاسبه نرخ اجرای ۴ پایه" />}>
              <HabitFidelityMatrix
                currentCycle={currentCycle}
                metrics={metrics}
                logs={logs}
              />
            </Suspense>

            {/* Friction Analysis & Critical Vulnerabilities (تحلیل اصطکاک و ریشه‌یابی کلان) */}
            <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-4 items-stretch">
              {/* Vulnerability Radar */}
              <Card className="flex flex-col justify-between space-y-4">
                <div className="flex-1 flex flex-col">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 radius-container surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
                      <ShieldAlert className="w-5 h-5 text-role-secondary" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-role-primary">
                        عادت‌هایی که بیشتر می‌لغزند
                      </h3>
                      <p className="text-xs text-role-secondary mt-0.5">
                        پایه‌های تعهد با نرخ اجرای کمتر از ۷۰٪
                      </p>
                    </div>
                  </div>

                  {metrics.logsCount === 0 ? (
                    <Card nested layout="metric" className="text-center flex-1 flex flex-col items-center justify-center my-auto">
                      <div className="w-10 h-10 radius-control surface-z3 flex items-center justify-center mx-auto text-role-secondary mb-2">
                        <BarChart3 className="w-5 h-5 text-role-secondary" />
                      </div>
                      <p className="text-sm font-bold text-role-primary">
                        هنوز داده‌ای نیست
                      </p>
                      <p className="text-xs text-role-secondary mt-1 max-w-sm text-center leading-relaxed">
                        یک روز در میدان نبرد ثبت کن تا نقاط لغزش دیده شوند.
                      </p>
                    </Card>
                  ) : metrics.vulnerableHabits.length === 0 ? (
                    <Card nested layout="metric" className="text-center flex-1 flex flex-col items-center justify-center my-auto">
                      <CheckCircle2 className="w-8 h-8 text-success mb-2" />
                      <p className="text-sm font-bold text-role-primary">
                        پایداری کامل پایه‌ها
                      </p>
                      <p className="text-xs text-role-secondary mt-1 max-w-sm text-center">
                        تمام ۴ پایه تعهد در این چرخه با نرخ بالای ۷۰٪ در وضعیت کاملاً پایدار قرار دارند.
                      </p>
                    </Card>
                  ) : (
                    <div className="space-y-2">
                      {metrics.vulnerableHabits.map(v => (
                        <Card nested key={v.key} className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-sm text-role-primary flex items-center gap-2 flex-wrap">
                              <span>{v.titleFa}</span>
                              <Badge intent="danger">
                                {toPersianDigits(v.ratePct)}٪ موفقیت
                              </Badge>
                            </div>
                            <p className="text-xs text-role-secondary mt-0.5">
                              {toPersianDigits(v.successCount)} روز اجرا از {toPersianDigits(v.totalEvaluated)} روز ارزیابی شده
                            </p>
                          </div>

                          <div className="w-24 surface-z0 h-2.5 radius-pill overflow-hidden shrink-0 border-standard">
                            <div 
                              className="bg-danger-bold h-full radius-pill" 
                              style={{ width: `${v.ratePct}%` }}
                            />
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              </Card>

              {/* Dominant Failure Patterns */}
              <Card className="flex flex-col justify-between space-y-4">
                <div className="flex-1 flex flex-col">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 radius-container surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
                      <Activity className="w-5 h-5 text-role-secondary" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-role-primary">
                        الگوهای اصطکاک و ریشه‌یابی
                      </h3>
                    </div>
                  </div>

                  <div className="space-y-3 flex-1 flex flex-col justify-center">
                    <Card nested>
                      <div className="text-xs text-role-secondary">غالب‌ترین دلیل افت در این چرخه:</div>
                      <div className="text-base font-semibold text-role-primary mt-1 flex items-center gap-2">
                        <AlertOctagon className="w-4 h-4 text-role-muted shrink-0" />
                        <span>{metrics.logsCount === 0 ? 'در انتظار ثبت در میدان نبرد' : metrics.dominantFailureReason}</span>
                      </div>
                    </Card>

                    <Card nested>
                      <div className="text-xs text-role-secondary">زمانی که بیشتر می‌لغزی:</div>
                      <div className="text-base font-semibold text-role-primary mt-1 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-role-muted shrink-0" />
                        <span>{metrics.logsCount === 0 ? 'در انتظار ثبت در میدان نبرد' : metrics.dominantFailureTime}</span>
                      </div>
                    </Card>
                  </div>
                </div>
              </Card>
            </div>
          </motion.div>
  );
};
