/**
 * The season story card (PRD 4.1, ADR-039 §8 «کارت استوری»): what a 9:16 picture of one season
 * may say, as one pure function. Only the season's own facts go in: its title and meaning, the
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
import type { GoalFocusLookup } from './dayFocus';
import { countSeasonDays, seasonDays, type SeasonDayState } from './seasonDays';

export interface SeasonStoryModel {
  title: string;
  /** The season's meaning (the user chose it for the season; it is the card's one sentence). */
  meaning: string;
  /** Whole percent, or null before the first closed day. */
  adherencePercent: number | null;
  standardDays: number;
  masteryDays: number;
  closedDays: number;
  /** One state per season day, in order. */
  days: SeasonDayState[];
  /** «۶ آذر تا ۵ دی». */
  rangeFa: string;
  /** «روز ۲۵ از ۳۰» while the season runs; «۳۰ روز» once it ended. */
  progressFa: string;
  ended: boolean;
}

/** Keys a story model may carry; anything else is a privacy leak (test guard). */
export const SEASON_STORY_KEYS: ReadonlyArray<keyof SeasonStoryModel> = [
  'title',
  'meaning',
  'adherencePercent',
  'standardDays',
  'masteryDays',
  'closedDays',
  'days',
  'rangeFa',
  'progressFa',
  'ended',
];

/**
 * The card for a real season with at least one closed day; null otherwise (the sample is not the
 * user's season, and a card with no closed day has nothing honest to show).
 */
export function buildSeasonStory(
  cycle: Cycle,
  logs: DailyLog[],
  allCycles: Cycle[],
  logicalToday: string,
  goalFocus: GoalFocusLookup
): SeasonStoryModel | null {
  if (isSampleCycle(cycle)) return null;
  const real = allCycles.filter((c) => !isSampleCycle(c));
  const metrics = computeCycleMetrics(cycle, logs, real.some((c) => c.id === cycle.id) ? real : [...real, cycle], logicalToday, goalFocus);
  if (metrics.cycleAdherenceRate == null || metrics.eligibleDaysCount === 0) return null;
  const days = seasonDays(cycle, logs, logicalToday, goalFocus);
  const counts = countSeasonDays(days);
  const ended = isSeasonOver(cycle, logicalToday);
  const n = toPersianDigits;
  const elapsed = days.filter((d) => d.state !== 'future').length;
  return {
    title: cycle.title.trim(),
    meaning: (cycle.targetTheme || '').trim(),
    adherencePercent: Math.round(metrics.cycleAdherenceRate * 100),
    standardDays: counts.standard,
    masteryDays: counts.mastery,
    closedDays: metrics.eligibleDaysCount,
    days: days.map((d) => d.state),
    rangeFa: `${formatPersianDate(cycle.startDate, { short: true })} تا ${formatPersianDate(cycle.endDate, { short: true })}`,
    progressFa: ended ? `${n(days.length)} روز` : `روز ${n(elapsed)} از ${n(days.length)}`,
    ended,
  };
}

/** File name for the saved picture (ASCII, no user text). */
export function seasonStoryFileName(cycle: Pick<Cycle, 'startDate'>): string {
  return `bushido-season-${cycle.startDate}.png`;
}
