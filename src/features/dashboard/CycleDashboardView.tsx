import React, { useMemo, useState } from 'react';
import { Archive, CalendarDays, Flag, ImageIcon, Layers, Settings2, Target, Trophy } from 'lucide-react';
import type { Cycle, CycleMetrics, DailyLog, Goal, GoalHabit, Review } from '../../../shared/types';
import { isCycleEndReviewDue } from '../../../shared/engine/cycleEnd';
import { FOUNDATION_HABITS } from '../../../shared/engine/bushidoCalculations';
import { countSeasonDays, seasonDays, summarizeSeasonGoals, seasonGoalsSentenceFa, seasonRecords } from '../../../shared/engine/seasonDays';
import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR, formatPersianDate } from '../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { isSampleCycle } from '../../../shared/engine/sampleData';
import { hasSeasonMonths, seasonMonthNameFa, seasonMonthOf } from '../../../shared/engine/seasonMonths';
import { seasonMissionRows } from '../../../shared/engine/seasonMission';
import { SeasonTrail } from '../../shared/components/scene/SeasonTrail';
import { buildSeasonStory, seasonStoryFileName } from '../../../shared/engine/seasonStory';
import { SeasonStoryDialog } from '../story/SeasonStoryDialog';
import { SeasonDayMap } from '../../shared/components/charts/SeasonDayMap';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { useGoalFocus } from '../goals/GoalFocusContext';
import { PILLAR_ICONS } from '../../shared/components/brand/pillarIcons';
import { Button, Card, HeroPanel, List, ListRow, PageHeader, Progress, RowButton, SectionHeader } from '../../design-system';

interface CycleDashboardViewProps {
  currentCycle?: Cycle | null;
  metrics?: CycleMetrics | null;
  /** Ready sentence for the last days of the open month (src/app decides), or null. */
  monthEndNote?: string | null;
  logs: DailyLog[];
  cycles?: Cycle[];
  goals?: Goal[];
  /** Goal steps, for the titles of «مأموریت این فصل». */
  goalHabits?: GoalHabit[];
  nightOwlCutoffHour?: number;
  /** @deprecated Stored all-time numbers were never updated; records come from the data (seasonRecords). */
  allTimeSettings?: unknown;
  onNavigateTab: (tab: string) => void;
  onOpenCreateCycle?: () => void;
  /** Opens the current-season settings sheet (ADR-026 §2). */
  onOpenCycleSettings?: () => void;
  reviews?: Review[];
  /** ADR-025: opens the season-end review. */
  onOpenCycleEndReview?: (cycleId: string) => void;
}

const n = toPersianDigits;

/** «مأموریت این فصل» shows this many steps; the rest live on the goals tab. */
const SEASON_MISSION_ROWS = 3;

/**
 * «مسیر» (PRD part 2, tab 2; ADR-039 §1 status page): where the season stands, at a glance.
 * One hero (adherence in the title, the season as a trail up the ridge, the calendar progress as
 * its bar), then the day map whose legend is the day counts, the four pillars across the season,
 * the season's mission per goal step, and the all-time records. Every number on the page points
 * at exactly what it counts; mastery and reviewed days are subsets and are drawn as such.
 */
const CycleDashboardViewComponent: React.FC<CycleDashboardViewProps> = ({
  currentCycle,
  metrics,
  monthEndNote = null,
  logs,
  goals = [],
  goalHabits = [],
  cycles = [],
  nightOwlCutoffHour = DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  onNavigateTab,
  onOpenCreateCycle,
  onOpenCycleSettings,
  reviews = [],
  onOpenCycleEndReview,
}) => {
  const logicalToday = openLogicalTodayDate(nightOwlCutoffHour);
  const goalFocus = useGoalFocus();
  const days = useMemo(
    () => (currentCycle ? seasonDays(currentCycle, logs, logicalToday, goalFocus) : []),
    [currentCycle, logs, logicalToday, goalFocus]
  );
  const counts = useMemo(() => countSeasonDays(days), [days]);
  const story = useMemo(
    () => (currentCycle ? buildSeasonStory(currentCycle, logs, cycles, logicalToday, goalFocus) : null),
    [currentCycle, logs, cycles, logicalToday, goalFocus]
  );
  const missionRows = useMemo(
    () =>
      currentCycle
        ? seasonMissionRows({ season: currentCycle, goalFocus, habits: goalHabits, logicalToday })
        : [],
    [currentCycle, goalFocus, goalHabits, logicalToday]
  );
  const [storyOpen, setStoryOpen] = useState(false);

  if (!currentCycle || !metrics) {
    return (
      <div className="ds-page-stack w-full" dir="rtl">
        <CompactEmptyCycleState
          onOpenCreateCycle={onOpenCreateCycle || (() => onNavigateTab('archives'))}
          secondaryAction={{ label: 'سوابق فصل‌ها', onClick: () => onNavigateTab('archives') }}
        />
      </div>
    );
  }

  const isDemo = isSampleCycle(currentCycle);
  const cycleEndDue = Boolean(onOpenCycleEndReview) && isCycleEndReviewDue(currentCycle, reviews, logicalToday);
  const spanDays = days.length || metrics.elapsedDays + metrics.remainingDays;
  const elapsed = Math.min(metrics.elapsedDays, spanDays);
  const closedDays = metrics.eligibleDaysCount;
  const rate = metrics.cycleAdherenceRate;

  const heroTitle = rate == null ? 'هنوز روزی بسته نشده' : `${n(Math.round(rate * 100))}٪ پایبندی`;
  // The denominator is the open part only; the month is named while the season runs (ADR-046 §1).
  const monthName =
    hasSeasonMonths(currentCycle) && logicalToday >= currentCycle.startDate && logicalToday <= currentCycle.endDate
      ? `، ${seasonMonthNameFa(seasonMonthOf(currentCycle.startDate, logicalToday))}`
      : '';
  const dayOf = `روز ${n(elapsed)} از ${n(spanDays)}${monthName}`;
  const heroMessage =
    metrics.status === 'upcoming'
      ? `این فصل ${formatPersianDate(currentCycle.startDate, { short: true })} شروع می‌شود.`
      : rate == null
        ? `${dayOf}؛ پایبندی از اولین روز بسته شمرده می‌شود.`
        : `${dayOf}؛ ${n(counts.standard)} روز استاندارد از ${n(closedDays)} روز بسته.`;

  const seasonGoals = summarizeSeasonGoals(goals, currentCycle);
  const goalsLine =
    seasonGoals.active + seasonGoals.ended > 0
      ? 'هنوز روز برنامه‌ریزی‌شده‌ای نگذشته.'
      : seasonGoalsSentenceFa(seasonGoals);

  const pillarDone = (key: (typeof FOUNDATION_HABITS)[number]['key']) =>
    days.filter((d) => d.state !== 'future' && d.state !== 'open' && d.pillars.includes(key)).length;

  const best = seasonRecords(
    cycles.some((c) => c.id === currentCycle.id) ? cycles : [...cycles, currentCycle],
    logs,
    logicalToday,
    goalFocus
  );
  const records = [
    {
      id: 'streak',
      label: 'طولانی‌ترین زنجیرهٔ کل',
      value: Math.max(best.longestStreak, metrics.maxPureStreak),
      current: metrics.maxPureStreak,
    },
    {
      id: 'standard',
      label: 'بیشترین روز استاندارد در یک فصل',
      value: Math.max(best.mostStandardDays, metrics.standardDaysCount),
      current: metrics.standardDaysCount,
    },
    {
      id: 'mastery',
      label: 'بیشترین روز پیشرو در یک فصل',
      value: Math.max(best.mostMasteryDays, metrics.masteryDaysCount),
      current: metrics.masteryDaysCount,
    },
  ];

  return (
    <div className="ds-page-stack w-full" dir="rtl" id="path-view">
      <PageHeader
        id="path-season-header"
        title={currentCycle.title}
        subtitle={
          <>
            {formatPersianDate(currentCycle.startDate, { short: true })} تا {formatPersianDate(currentCycle.endDate, { short: true })}
            {currentCycle.endedEarlyAt ? ' (پایان زودهنگام)' : ''}
            {currentCycle.targetTheme ? `؛ ${currentCycle.targetTheme}` : ''}
          </>
        }
        actions={
          <>
            {onOpenCycleSettings && !isDemo ? (
              <Button
                variant="icon"
                id="dashboard-cycle-settings-btn"
                onClick={onOpenCycleSettings}
                aria-label="تنظیمات فصل"
                title="تنظیمات فصل"
              >
                <Settings2 aria-hidden="true" />
              </Button>
            ) : null}
            {story ? (
              <Button
                variant="icon"
                id="dashboard-season-story-btn"
                onClick={() => setStoryOpen(true)}
                aria-label="کارت فصل"
                title="کارت فصل"
              >
                <ImageIcon aria-hidden="true" />
              </Button>
            ) : null}
            <Button
              variant="icon"
              id="dashboard-all-cycles-btn"
              onClick={() => onNavigateTab('archives')}
              aria-label="سوابق فصل‌ها"
              title="سوابق فصل‌ها"
            >
              <Archive aria-hidden="true" />
            </Button>
          </>
        }
      />

      <HeroPanel
        id="path-season-status"
        label="وضعیت فصل"
        visual={<SeasonTrail days={days} />}
        title={heroTitle}
        message={<span id="path-season-message">{heroMessage}</span>}
        footer={
          <div className="flex flex-col gap-3">
            <Progress value={elapsed} max={Math.max(1, spanDays)} intent="neutral" aria-label="روزهای گذشتهٔ فصل" />
            {cycleEndDue ? (
              <Button variant="primary"
                id="dashboard-cycle-end-review-btn"
                onClick={() => onOpenCycleEndReview && onOpenCycleEndReview(currentCycle.id)}
                className="self-start"
              >
                <Flag aria-hidden="true" />
                <span>مرور پایان فصل</span>
              </Button>
            ) : null}
          </div>
        }
      />

      <section aria-labelledby="path-days-title">
        <SectionHeader
          id="path-days-title"
          icon={<CalendarDays aria-hidden="true" />}
          title="روزهای فصل"
          trailing={metrics.pureStreak > 0 ? <span>زنجیرهٔ این فصل: {n(metrics.pureStreak)} روز</span> : null}
        />
        <Card>
          <SeasonDayMap days={days} counts={counts} id="path-day-map" />
          {monthEndNote ? (
            <p id="path-month-end-note" className="text-sm text-role-secondary leading-relaxed mt-3">{monthEndNote}</p>
          ) : null}
        </Card>
      </section>

      <section aria-labelledby="path-pillars-title">
        <SectionHeader
          id="path-pillars-title"
          icon={<Layers aria-hidden="true" />}
          title="چهار پایه در این فصل"
          trailing={closedDays > 0 ? <span>از {n(closedDays)} روز بسته</span> : null}
        />
        <Card>
          {closedDays === 0 ? (
            <p className="text-sm text-role-secondary leading-relaxed" id="path-pillars-empty">
              هنوز روزی بسته نشده؛ از فردا هر پایه شمرده می‌شود.
            </p>
          ) : (
            <List aria-label="پایه‌ها">
              {FOUNDATION_HABITS.map((h) => {
                const done = Math.min(pillarDone(h.key), closedDays);
                return (
                  <ListRow key={h.key} className="ds-row-item ds-row-static">
                    <span className="ds-row-item__chip" aria-hidden="true">{PILLAR_ICONS[h.key]}</span>
                    <span className="ds-row-item__text">
                      <span className="ds-row-item__heading">
                        <span className="ds-row-item__title">{h.titleFa}</span>
                        <span className="ds-row-item__meta tabular-nums">
                          {n(done)} از {n(closedDays)}
                        </span>
                      </span>
                      <Progress value={done} max={closedDays} intent="neutral" aria-label={`${h.titleFa}: ${n(done)} از ${n(closedDays)} روز`} />
                    </span>
                  </ListRow>
                );
              })}
            </List>
          )}
          {metrics.dominantFailureReason && metrics.dominantFailureReason !== 'بدون شکست' ? (
            <p className="text-xs text-role-muted leading-relaxed mt-3">
              بیشترین دلیلی که در کالبدشکافی‌ها نوشته‌ای: {metrics.dominantFailureReason}
            </p>
          ) : null}
          {counts.capacityDrop > 0 ? (
            <p id="path-capacity-drop" className="text-xs text-role-muted leading-relaxed mt-1">
              روز ناقص با افت ظرفیت: {n(counts.capacityDrop)}
            </p>
          ) : null}
        </Card>
      </section>

      <section aria-labelledby="path-goals-title">
        <SectionHeader
          id="path-goals-title"
          icon={<Target aria-hidden="true" />}
          title="مأموریت این فصل"
          trailing={
            <Button variant="ghost" id="path-goals-link" onClick={() => onNavigateTab('goals')}>
              اهداف
            </Button>
          }
        />
        <Card>
          {missionRows.length === 0 ? (
            <p className="text-sm text-role-secondary leading-relaxed" id="path-goals-summary">{goalsLine}</p>
          ) : (
            <List aria-label="گام‌های مأموریت">
              {missionRows.slice(0, SEASON_MISSION_ROWS).map((row) => {
                const text = `${n(row.done)} از ${n(row.planned)} روز برنامه‌ریزی‌شده`;
                return (
                  <ListRow key={row.habitId} className="ds-row-item ds-row-static" data-testid="path-mission-row">
                    <span className="ds-row-item__chip" aria-hidden="true">
                      <Target />
                    </span>
                    <span className="ds-row-item__text">
                      <span className="ds-row-item__heading">
                        <span className="ds-row-item__title">{row.title}</span>
                        <span className="ds-row-item__meta tabular-nums">{text}</span>
                      </span>
                      <Progress value={row.done} max={row.planned} intent="neutral" aria-label={`${row.title}: ${text}`} />
                    </span>
                  </ListRow>
                );
              })}
              {missionRows.length > SEASON_MISSION_ROWS ? (
                <ListRow>
                  <RowButton layout="item" id="path-mission-all" onClick={() => onNavigateTab('goals')}>
                    <span className="ds-row-item__text">
                      <span className="ds-row-item__title">همهٔ گام‌ها در اهداف</span>
                    </span>
                  </RowButton>
                </ListRow>
              ) : null}
            </List>
          )}
        </Card>
      </section>

      <section aria-labelledby="path-records-title">
        <SectionHeader id="path-records-title" icon={<Trophy aria-hidden="true" />} title="رکوردها" />
        <Card>
          <List aria-label="رکوردهای همهٔ فصل‌ها">
            {records.map((r) => (
              <ListRow key={r.id} className="ds-row-item ds-row-static" id={`path-record-${r.id}`}>
                <span className="ds-row-item__text">
                  <span className="ds-row-item__title">{r.label}</span>
                  <span className="ds-row-item__meta">این فصل: {n(r.current)} روز</span>
                </span>
                <span className="ds-row-item__value">{n(r.value)} روز</span>
              </ListRow>
            ))}
          </List>
        </Card>
      </section>
      <SeasonStoryDialog
        open={storyOpen}
        model={story}
        fileName={seasonStoryFileName(currentCycle)}
        onClose={() => setStoryOpen(false)}
      />
    </div>
  );
};

export const CycleDashboardView = React.memo(CycleDashboardViewComponent);
