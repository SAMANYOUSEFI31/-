import React, { useState, useRef, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Cycle, CycleMetrics, DailyLog, Review } from '../../../shared/types';
import { isCycleEndReviewDue } from '../../../shared/engine/cycleEnd';
import { addDaysToDate, formatPersianDate } from '../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { resolveCycleLengthDays } from '../../../shared/config/cycleConfig';
import { ResponsiveSubTabBar, SubTabItem } from '../../shared/components/layout/ResponsiveSubTabBar';
import { ChartLoadingFallback } from '../../shared/components/charts/ChartLoadingFallback';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';

// Lazy load heavy chart & matrix components for fast initial view render
const HabitFidelityMatrix = React.lazy(() => 
  import('../../shared/components/charts/HabitFidelityMatrix').then(m => ({ default: m.HabitFidelityMatrix }))
);
const TacticalHeatmap90 = React.lazy(() => 
  import('../../shared/components/charts/TacticalHeatmap90').then(m => ({ default: m.TacticalHeatmap90 }))
);
import { 
  ShieldCheck, 
  AlertOctagon, 
  Award, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  Zap, 
  Activity, 
  ShieldAlert, 
  Trophy, 
  LayoutDashboard,
  Gauge,
  Grid3X3,
  BarChart3,
  Plus,
  Compass,
  CircleDot,
  AlertTriangle,
  Archive,
  Flag,
  Settings2
} from 'lucide-react';
import { DashboardOverviewTab } from './components/DashboardOverviewTab';
import { DashboardHeatmapTab } from './components/DashboardHeatmapTab';
import { DashboardAnalyticsTab } from './components/DashboardAnalyticsTab';
import { isSampleCycle } from '../../../shared/engine/sampleData';

import { Button } from '../../design-system';
interface CycleDashboardViewProps {
  currentCycle?: Cycle | null;
  metrics?: CycleMetrics | null;
  logs: DailyLog[];
  cycles?: Cycle[];
  nightOwlCutoffHour?: number;
  allTimeSettings?: {
    allTimeMaxStreak?: number;
    allTimeMaxScore?: number;
    allTimeMaxStandardDays?: number;
  };
  onNavigateTab: (tab: string) => void;
  onOpenCreateCycle?: () => void;
  /** Opens the current-cycle settings sheet (ADR-026 §2). */
  onOpenCycleSettings?: () => void;
  reviews?: Review[];
  /** ADR-025: opens the cycle-end review (replaces the old court hand-off). */
  onOpenCycleEndReview?: (cycleId: string) => void;
}

type DashboardSubTab = 'overview' | 'heatmap' | 'analytics';

const CycleDashboardViewComponent: React.FC<CycleDashboardViewProps> = ({
  currentCycle,
  metrics,
  logs,
  cycles = [],
  nightOwlCutoffHour = 4,
  allTimeSettings,
  onNavigateTab,
  onOpenCreateCycle,
  onOpenCycleSettings,
  reviews = [],
  onOpenCycleEndReview
}) => {
  const [activeSubTab, setActiveSubTab] = useState<DashboardSubTab>('overview');
  const [navDirection, setNavDirection] = useState<number>(0);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const logicalToday = openLogicalTodayDate(nightOwlCutoffHour);

  if (!currentCycle || !metrics) {
    return (
      <div className="space-y-6 max-w-lg mx-auto py-12 px-4 animate-in fade-in duration-200" dir="rtl">
        <CompactEmptyCycleState
          onOpenCreateCycle={onOpenCreateCycle || (() => onNavigateTab('archives'))}
          secondaryAction={{
            label: "مشاهده بایگانی",
            onClick: () => onNavigateTab('archives')
          }}
        />
      </div>
    );
  }

  const cycleEndDue = Boolean(onOpenCycleEndReview) && isCycleEndReviewDue(currentCycle, reviews, logicalToday);

  // All-time highest streak and score records calculation
  const allTimeMaxStreak = Math.max(
    metrics.globalLiveStreak,
    metrics.maxPureStreak,
    allTimeSettings?.allTimeMaxStreak || 0
  );

  const allTimeMaxScore = Math.max(
    metrics.totalScore,
    allTimeSettings?.allTimeMaxScore || 0
  );

  const allTimeMaxStandardDays = Math.max(
    metrics.standardDaysCount,
    allTimeSettings?.allTimeMaxStandardDays || 0
  );

  const cycleLengthDays = resolveCycleLengthDays(currentCycle);
  // Real span: an early-ended cycle is shorter than its planned length (ADR-023 §4).
  const cycleSpanDays = metrics.elapsedDays + metrics.remainingDays || cycleLengthDays;
  const elapsedPercentage = Math.min(100, Math.round((metrics.elapsedDays / cycleSpanDays) * 100));

  const hasVulnerabilities = metrics.vulnerableHabits.length > 0;

  const SUB_TABS: SubTabItem<DashboardSubTab>[] = [
    { 
      id: 'overview', 
      label: 'دید کلی', 
      icon: Gauge
    },
    { 
      id: 'heatmap', 
      label: `نقشه ${toPersianDigits(cycleLengthDays)} روزه`, 
      icon: Grid3X3
    },
    { 
      id: 'analytics', 
      label: 'ماتریس عادات', 
      icon: BarChart3, 
      hasAlert: metrics.logsCount > 0 && hasVulnerabilities
    },
  ];

  const switchSubTab = (newTab: DashboardSubTab) => {
    const currentIndex = SUB_TABS.findIndex(t => t.id === activeSubTab);
    const nextIndex = SUB_TABS.findIndex(t => t.id === newTab);
    if (currentIndex !== nextIndex) {
      setNavDirection(nextIndex > currentIndex ? 1 : -1);
      setActiveSubTab(newTab);
    }
  };

  // Touch swipe gesture handlers (smart vector disambiguation for fluid sub-tab swiping)
  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    // Only exclude active form inputs; allow smooth swiping starting on cards and matrix squares
    if (target.closest('textarea, input, select, [data-no-swipe], [contenteditable="true"]')) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;
    const elapsed = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    // Strict intentional threshold:
    // 1. Vector slope > 1.8 to strictly reject vertical scrolls
    // 2. Clear deliberate movement (>= 65px) or swift flick (>= 45px under 280ms)
    const isQuickFlick = elapsed < 280 && Math.abs(deltaX) >= 45;
    const isStandardSwipe = Math.abs(deltaX) >= 65;

    if ((isStandardSwipe || isQuickFlick) && Math.abs(deltaX) > Math.abs(deltaY) * 1.8) {
      const currentIndex = SUB_TABS.findIndex(t => t.id === activeSubTab);
      if (deltaX < 0) {
        // Swipe Left -> Next Tab in RTL
        if (currentIndex < SUB_TABS.length - 1) {
          switchSubTab(SUB_TABS[currentIndex + 1].id);
        }
      } else {
        // Swipe Right -> Prev Tab in RTL
        if (currentIndex > 0) {
          switchSubTab(SUB_TABS[currentIndex - 1].id);
        }
      }
    }
  };

  const isDemoCycle = isSampleCycle(currentCycle);

  return (
    <div 
      className="space-y-4 touch-pan-y w-full select-none" 
      dir="rtl"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* 1. Cycle Hero Header (Obsidian Design System Alignment) */}
      <div className="entity-hero-panel w-full max-w-full p-4 sm:p-5 relative overflow-hidden">
        <div className="grid grid-cols-1 @2xl:grid-cols-12 gap-4 items-stretch">
          {/* Main Info Column — medium+ two-pane hero */}
          <div className="@2xl:col-span-8 flex flex-col justify-between space-y-3 sm:space-y-4">
            <div className="space-y-3">
              {/* Top Row: Temporal Timeline Cluster (روز چند از ۹۰ + بازه تاریخ) followed by Status */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="entity-telemetry-badge font-mono shrink-0 inline-flex items-center gap-2 shadow-raised">
                  <span className="font-bold text-role-primary">روز {toPersianDigits(metrics.elapsedDays)}</span>
                  <span className="text-role-muted">از</span>
                  <span className="font-bold text-role-secondary">{toPersianDigits(cycleSpanDays)}</span>
                  <span className="text-role-muted text-xs">|</span>
                  <span className="text-role-secondary text-xs font-sans">{formatPersianDate(currentCycle.startDate, { short: true })} تا {formatPersianDate(currentCycle.endDate, { short: true })}{currentCycle.endedEarlyAt ? ' (پایان زودهنگام)' : ''}</span>
                </div>

                {/* When the review is due its button carries the state: no second «ready» chip beside it (one state, one place). */}
                {!(metrics.status === 'ready_for_court' && cycleEndDue) && (
                <div className={`entity-status-badge font-bold inline-flex items-center gap-2 shadow-raised ${
                  metrics.status === 'active'
                    ? 'bg-success-subtle border border-success-subtle text-success'
                    : metrics.status === 'ready_for_court'
                    ? 'bg-info-subtle border border-info-subtle text-info'
                    : metrics.status === 'overlap_error'
                    ? 'bg-danger-subtle border border-danger-subtle text-danger'
                    : 'surface-z2 border-standard text-role-secondary'
                }`}>
                  {metrics.status === 'active' && <CircleDot className="w-3.5 h-3.5 text-success shrink-0" />}
                  {metrics.status === 'upcoming' && <Clock className="w-3.5 h-3.5 text-role-muted shrink-0" />}
                  {metrics.status === 'archived' && <Archive className="w-3.5 h-3.5 text-role-muted shrink-0" />}
                  {metrics.status === 'ready_for_court' && <Flag className="w-3.5 h-3.5 text-info shrink-0" />}
                  {metrics.status === 'overlap_error' && <AlertTriangle className="w-3.5 h-3.5 text-danger shrink-0" />}
                  <span className="whitespace-nowrap leading-none">{metrics.statusLabelFa}</span>
                </div>
                )}

                {cycleEndDue && (
                  <Button variant="primary"
                    id="dashboard-cycle-end-review-btn"
                    type="button"
                    onClick={() => onOpenCycleEndReview(currentCycle.id)}
                    className="min-h-11 text-xs font-bold px-3 py-1 radius-control-sm inline-flex items-center justify-center gap-2 shadow-raised focus-ring-tactical whitespace-nowrap cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="leading-none">مرور پایان چرخه</span>
                  </Button>
                )}

                {/* No «Demo» chip: the sticky sample bar already says it on every tab (one state, one place). */}
                <div className="ms-auto flex items-center gap-2">
                  {onOpenCycleSettings && !isDemoCycle && !currentCycle.isArchived && (
                    <Button variant="ghost"
                      id="dashboard-cycle-settings-btn"
                      type="button"
                      onClick={onOpenCycleSettings}
                      className="min-h-11 px-2 radius-control-sm inline-flex items-center gap-2 text-xs font-bold focus-ring-tactical whitespace-nowrap"
                    >
                      <Settings2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>تنظیمات چرخه</span>
                    </Button>
                  )}
                  <Button variant="ghost"
                    id="dashboard-all-cycles-btn"
                    type="button"
                    onClick={() => onNavigateTab('archives')}
                    className="min-h-11 px-2 radius-control-sm inline-flex items-center gap-2 text-xs font-bold focus-ring-tactical whitespace-nowrap"
                  >
                    <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>همهٔ چرخه‌ها</span>
                  </Button>
                </div>
              </div>

              <h1 className="text-3xl font-bold text-role-primary tracking-tight">
                {currentCycle.title}
              </h1>

              <p className="text-sm text-role-secondary leading-relaxed max-w-3xl">
                <span className="font-bold text-role-primary">معنا یا چرایی چرخه: </span>
                {currentCycle.targetTheme || `معنا یا چرایی این ${toPersianDigits(cycleLengthDays)} روز را بنویس و هر روز یک قدم کوچک برایش بردار.`}
              </p>
              {currentCycle.customHabitTitle?.trim() ? (
                <p className="text-xs text-role-secondary leading-relaxed max-w-3xl">
                  <span className="font-bold text-role-primary">عادت پنجم: </span>
                  {currentCycle.customHabitTitle.trim()}
                  {currentCycle.customHabitSubtitle?.trim()
                    ? ` — ${currentCycle.customHabitSubtitle.trim()}`
                    : ''}
                </p>
              ) : null}

              {/* Progress Bar for 90 Days */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs text-role-secondary font-mono">
                  <span>پیشروی تقویمی دوره</span>
                  <span>{toPersianDigits(elapsedPercentage)}٪ سپری شده</span>
                </div>
                <div className="w-full surface-z0 h-2 radius-pill overflow-hidden border-standard">
                  <div
                    className="bg-brand-bold h-full w-full origin-right radius-pill transition-transform duration-[var(--duration-slow)] motion-reduce:transition-none"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, elapsedPercentage / 100))})` }}
                  />
                </div>
              </div>
            </div>

            {/* Coach Voice Banner */}
            <div className="w-full surface-z2 radius-container p-4 flex items-start gap-3 mt-1 shadow-raised">
              <div className="w-9 h-9 radius-control surface-z3 flex items-center justify-center text-role-secondary shrink-0">
                <Compass className="w-4.5 h-4.5 text-role-secondary" />
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-bold text-role-secondary block">یادداشت کوتاه مربی:</span>
                <p className="text-sm text-role-primary font-semibold mt-0.5 leading-relaxed">
                  {metrics.coachMessage}
                </p>
              </div>
            </div>
          </div>

          {/* Live streak summary — discipline index UI shelved (see docs/shelved-ideas.md) */}
          <div 
            id="cycle-live-streak-card"
            className="@2xl:col-span-4 entity-metric-card-nested p-4 text-center flex flex-col items-center justify-center gap-2 shadow-raised w-full max-w-65 mx-auto md:max-w-none md:w-full aspect-golden sm:aspect-auto select-none pointer-events-none"
          >
            <div id="cycle-live-streak-header" className="text-xs text-role-secondary font-semibold flex items-center justify-center gap-2 whitespace-nowrap">
              <span id="cycle-live-streak-header-label">نرخ پایبندی چرخه</span>
              <span id="cycle-live-streak-header-icon-wrap" className="inline-flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" />
              </span>
            </div>

            <div id="cycle-live-streak-value" className="text-4xl font-bold font-mono flex items-baseline justify-center gap-1 text-success">
              <span id="cycle-live-streak-number" className="leading-none">
                {metrics.cycleAdherenceRate == null
                  ? '—'
                  : toPersianDigits(Math.round(metrics.cycleAdherenceRate * 100))}
              </span>
              <span id="cycle-live-streak-unit" className="text-xs font-semibold text-role-muted inline-flex items-center gap-0.5">
                {metrics.cycleAdherenceRate == null ? '' : '٪'}
              </span>
            </div>
            <p className="text-xs text-role-secondary leading-relaxed text-center">
              زنجیرهٔ کل فرعی: {toPersianDigits(metrics.globalLiveStreak)} روز
            </p>
            
            <div id="cycle-live-streak-ribbon" className="flex items-center justify-center h-6 w-full">
              <div id="cycle-live-streak-status-badge" className={`entity-status-badge inline-flex items-center gap-2 ${
                metrics.standardDaysCount > 0
                  ? 'bg-success-subtle border border-success-subtle text-success'
                  : 'surface-z3 text-role-secondary'
              }`}>
                <span id="cycle-live-streak-status-icon-wrap" className="inline-flex items-center justify-center shrink-0">
                  {metrics.standardDaysCount === 0 ? (
                    <Clock className="w-3.5 h-3.5 text-role-muted" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                  )}
                </span>
                <span id="cycle-live-streak-status-label" className="whitespace-nowrap leading-none">
                  {metrics.logsCount === 0
                    ? 'هنوز روزی ثبت نشده'
                    : `${toPersianDigits(metrics.standardDaysCount)} روز استاندارد`}
                </span>
              </div>
            </div>

            <p id="cycle-live-streak-caption" className="text-xs text-role-muted text-center leading-normal">
              فقط اجرای واقعی و پیوسته؛ بدون میان‌بر
            </p>
          </div>
        </div>
      </div>

      {/* 2. Progressive Disclosure Sub-Segmented Navigation Control with Spring layoutId Indicator */}
      <ResponsiveSubTabBar<DashboardSubTab>
        tabs={SUB_TABS}
        activeTab={activeSubTab}
        onSelectTab={switchSubTab}
        layoutId="activeCycleSubTabIndicator"
      />

      {/* 3. Dynamic Animated Content Area with Directional Slide Transitions */}
      <AnimatePresence mode="wait" initial={false}>
        {activeSubTab === 'overview' && (
          <DashboardOverviewTab
            allTimeMaxScore={allTimeMaxScore}
            allTimeMaxStandardDays={allTimeMaxStandardDays}
            allTimeMaxStreak={allTimeMaxStreak}
            metrics={metrics}
            navDirection={navDirection}
          />
        )}

        {activeSubTab === 'heatmap' && (
          <DashboardHeatmapTab
            currentCycle={currentCycle}
            logs={logs}
            metrics={metrics}
            navDirection={navDirection}
            nightOwlCutoffHour={nightOwlCutoffHour}
          />
        )}

        {activeSubTab === 'analytics' && (
          <DashboardAnalyticsTab
            currentCycle={currentCycle}
            logs={logs}
            metrics={metrics}
            navDirection={navDirection}
          />
        )}

      </AnimatePresence>
    </div>
  );
};

export const CycleDashboardView = React.memo(CycleDashboardViewComponent);

