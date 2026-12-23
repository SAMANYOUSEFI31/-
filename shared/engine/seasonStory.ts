/**
 * The story card (PRD 4.1, ADR-039 §8 «کارت استوری»): what a 9:16 picture of one season, or of one
 * of its months («کارت ماه», ADR-052 §۶), may say, as one pure function. Only the season's own facts go in: its title and meaning, the
 * adherence rate, the standard and «روز پیشرو» counts and the state of each day. Notes, autopsies,
 * goal titles, the user's name and contact never reach the model, so the renderer cannot draw them
 * (guarded by tests/engine/season-story.test.ts).
 */
import type { Cycle, DailyLog } from '../types';
import { toPersianDigits } from '../utils/numberUtils';
import { formatPersianDate } from '../utils/dateUtils';
import { computeCycleMetrics } from './bushidoCalculations';
import { isSeasonOver } from './cycleEnd';
import { isSampleCycle } from './sampleData';
import { nextSeasonMonth, SEASON_MONTHS, seasonMonthNameFa } from './seasonMonths';
import type { GoalFocusLookup } from './dayFocus';
import { countSeasonDays, seasonDays, type SeasonDay, type SeasonDayState } from './seasonDays';

export interface SeasonStoryModel {
  title: string;
  /** The season's meaning (the user chose it for the season; it is the card's one sentence). */
  meaning: string;
  /** Whole percent, or null before the first closed day. A month counts all of its days. */
  adherencePercent: number | null;
  /** What the percent is of: one of two fixed texts, never the user's. */
  rateLabelFa: 'پایبندی فصل' | 'پایبندی ماه';
  standardDays: number;
  masteryDays: number;
  closedDays: number;
  /** One state per day of the season or month, in order. */
  days: SeasonDayState[];
  /** «۶ آذر تا ۵ دی». */
  rangeFa: string;
  /** «روز ۲۵ از ۳۰» while the season runs; «۳۰ روز» once it ended; «ماه اول از سه ماه». */
  progressFa: string;
  ended: boolean;
}

/** Keys a story model may carry; anything else is a privacy leak (test guard). */
export const SEASON_STORY_KEYS: ReadonlyArray<keyof SeasonStoryModel> = [
  'title',
  'meaning',
  'adherencePercent',
  'rateLabelFa',
  'standardDays',
  'masteryDays',
  'closedDays',
  'days',
  'rangeFa',
  'progressFa',
  'ended',
];

/** The month a «کارت ماه» is about: its station's dates and number. */
export interface SeasonStoryMonth {
  periodStart: string;
  periodEnd: string;
  month: number;
}

const rangeFa = (from: string, to: string) =>
  `${formatPersianDate(from, { short: true })} تا ${formatPersianDate(to, { short: true })}`;

/** «کارت ماه»: the same days «مرور ماه» counts (monthReport.ts). No card for a month with nothing logged. */
function buildMonthStory(cycle: Cycle, days: SeasonDay[], period: SeasonStoryMonth): SeasonStoryModel | null {
  const inMonth = days.filter((d) => d.date >= period.periodStart && d.date <= period.periodEnd);
  const counts = countSeasonDays(inMonth);
  const logged = counts.standard + counts.incomplete;
  if (logged === 0) return null;
  return {
    title: cycle.title.trim(),
    meaning: (cycle.targetTheme || '').trim(),
    adherencePercent: Math.round((counts.standard / inMonth.length) * 100),
    rateLabelFa: 'پایبندی ماه',
    standardDays: counts.standard,
    masteryDays: counts.mastery,
    closedDays: inMonth.length,
    days: inMonth.map((d) => d.state),
    rangeFa: rangeFa(period.periodStart, period.periodEnd),
    progressFa: `${seasonMonthNameFa(period.month)} از ${['یک', 'دو', 'سه'][SEASON_MONTHS - 1]} ماه`,
    // A month is never the season's end: no dusk.
    ended: false,
  };
}

/**
 * The card for a real season with at least one closed day; null otherwise (the sample is not the
 * user's season, and a card with no closed day has nothing honest to show). With `month`, the card
 * of that month alone.
 */
export function buildSeasonStory(
  cycle: Cycle,
  logs: DailyLog[],
  allCycles: Cycle[],
  logicalToday: string,
  goalFocus: GoalFocusLookup,
  month?: SeasonStoryMonth
): SeasonStoryModel | null {
  if (isSampleCycle(cycle)) return null;
  if (month) return buildMonthStory(cycle, seasonDays(cycle, logs, logicalToday, goalFocus), month);
  const real = allCycles.filter((c) => !isSampleCycle(c));
  const metrics = computeCycleMetrics(cycle, logs, real.some((c) => c.id === cycle.id) ? real : [...real, cycle], logicalToday, goalFocus);
  if (metrics.cycleAdherenceRate == null || metrics.eligibleDaysCount === 0) return null;
  const days = seasonDays(cycle, logs, logicalToday, goalFocus);
  const counts = countSeasonDays(days);
  // The open days running out is not the end while the next month can still open (ADR-052 §۶);
  // a season the user closed is over either way.
  const ended = isSeasonOver(cycle, logicalToday) && (Boolean(cycle.reportRead) || !nextSeasonMonth(cycle, real, logicalToday));
  const n = toPersianDigits;
  const elapsed = days.filter((d) => d.state !== 'future').length;
  return {
    title: cycle.title.trim(),
    meaning: (cycle.targetTheme || '').trim(),
    adherencePercent: Math.round(metrics.cycleAdherenceRate * 100),
    rateLabelFa: 'پایبندی فصل',
    standardDays: counts.standard,
    masteryDays: counts.mastery,
    closedDays: metrics.eligibleDaysCount,
    days: days.map((d) => d.state),
    rangeFa: rangeFa(cycle.startDate, cycle.endDate),
    progressFa: ended ? `${n(days.length)} روز` : `روز ${n(elapsed)} از ${n(days.length)}`,
    ended,
  };
}

/** File name for the saved picture (ASCII, no user text). */
export function seasonStoryFileName(cycle: Pick<Cycle, 'startDate'>, month?: number): string {
  return `bushido-${month ? `month-${month}` : 'season'}-${cycle.startDate}.png`;
}
