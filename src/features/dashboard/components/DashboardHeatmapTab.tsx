import React, { Suspense } from 'react';
import { motion } from 'motion/react';
import { Cycle, CycleMetrics, DailyLog } from '../../../types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { ChartLoadingFallback } from '../../../shared/components/charts/ChartLoadingFallback';
import {
  Flame, CheckCircle2, Award, AlertOctagon, ShieldCheck, AlertTriangle,
  Scale, Trophy, Activity, Zap, Clock, Calendar, Compass, Sparkles, Archive
} from 'lucide-react';

const HabitFidelityMatrix = React.lazy(() =>
  import('../../../shared/components/charts/HabitFidelityMatrix').then(m => ({ default: m.HabitFidelityMatrix }))
);
const TacticalHeatmap90 = React.lazy(() =>
  import('../../../shared/components/charts/TacticalHeatmap90').then(m => ({ default: m.TacticalHeatmap90 }))
);

export interface DashboardHeatmapTabProps {
  [key: string]: any;
}

export const DashboardHeatmapTab: React.FC<DashboardHeatmapTabProps> = (props) => {
  const {
    currentCycle,
    logs,
    metrics,
    navDirection,
    nightOwlCutoffHour = 4,
    onSelectDate
  } = props;

  return (
          <motion.div
            key="heatmap"
            initial={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? -16 : 16) : 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: navDirection !== 0 ? (navDirection > 0 ? 16 : -16) : 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
            className="space-y-6"
          >
            {/* 90-Day Tactical Heatmap (نقشه حرارتی و ماتریس ۹۰ روزه در ۳ فاز) */}
            <Suspense fallback={<ChartLoadingFallback type="heatmap" title="در حال بارگذاری نقشه حرارتی ۹۰ روزه..." subtitle="محاسبه وضعیت سلول‌های نبرد در ۳ فاز" />}>
              <TacticalHeatmap90
                currentCycle={currentCycle}
                metrics={metrics}
                logs={logs}
                nightOwlCutoffHour={nightOwlCutoffHour}
                onSelectDate={onSelectDate}
              />
            </Suspense>
          </motion.div>
  );
};
