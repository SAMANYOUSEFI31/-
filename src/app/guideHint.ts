import type { Cycle, UserProfile } from '../../shared/types';
import { isSampleCycle } from '../../shared/engine/sampleData';
import { canReadGuideDay, resolveOfferStatus } from '../../shared/offer/entitlement';
import { GUIDE_PROGRAM, guideDayForCycleDay } from '../../shared/offer/guideProgram';
import { daysBetween } from '../../shared/utils/dateUtils';

/**
 * The one quiet guide line (ADR-041 §8). It lives in src/app because the Product core never reads
 * pass fields (core-never-gated.test.ts); a screen only gets the finished content, or null.
 */
export interface GuideHint {
  day: number;
  title: string;
}

/** «روز سخت», offered after an autopsy is saved. */
export const HARD_DAY_LESSON = 16;

export function guideHint(
  profile: UserProfile | null | undefined,
  cycle: Cycle | null | undefined,
  logicalToday: string,
  kind: 'today' | 'hardDay',
  now?: Date
): GuideHint | null {
  if (!profile || !cycle || cycle.isArchived || isSampleCycle(cycle)) return null;
  if (logicalToday < cycle.startDate || logicalToday > cycle.endDate) return null;
  // Past the last lesson the guide is over, for both places.
  const seasonDay = guideDayForCycleDay(daysBetween(cycle.startDate, logicalToday) + 1);
  if (seasonDay === null) return null;
  const day = kind === 'hardDay' ? HARD_DAY_LESSON : seasonDay;
  const lesson = GUIDE_PROGRAM.days.find((d) => d.dayIndex === day);
  if (!lesson || !canReadGuideDay(resolveOfferStatus(profile, now).guide, Boolean(lesson.isPreview))) return null;
  return { day, title: lesson.title };
}
