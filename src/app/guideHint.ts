import type { Cycle, UserProfile } from '../../shared/types';
import { isSampleCycle } from '../../shared/engine/sampleData';
import { canMarkGuideLessons, resolveOfferStatus } from '../../shared/offer/entitlement';
import { GUIDE_PROGRAM, nextUnreadLesson } from '../../shared/offer/guideProgram';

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

/**
 * `next` = the first unread lesson, `hardDay` = its own lesson until it is read. Only for a reader
 * who can mark lessons read: anyone else would be offered the same lesson forever.
 */
export function guideHint(
  profile: UserProfile | null | undefined,
  cycle: Cycle | null | undefined,
  logicalToday: string,
  kind: 'next' | 'hardDay',
  isRead: (dayIndex: number) => boolean,
  now?: Date
): GuideHint | null {
  if (!profile || !cycle || isSampleCycle(cycle)) return null;
  if (logicalToday < cycle.startDate || logicalToday > cycle.endDate) return null;
  if (!canMarkGuideLessons(resolveOfferStatus(profile, now).guide)) return null;
  const lesson =
    kind === 'next'
      ? nextUnreadLesson(isRead)
      : GUIDE_PROGRAM.days.find((d) => d.dayIndex === HARD_DAY_LESSON && !isRead(d.dayIndex));
  return lesson ? { day: lesson.dayIndex, title: lesson.title } : null;
}
