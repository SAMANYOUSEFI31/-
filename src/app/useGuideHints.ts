import { useCallback, useEffect, useState } from 'react';
import type { Cycle, DailyLog, UserProfile } from '../../shared/types';
import { canMarkGuideLessons, resolveOfferStatus } from '../../shared/offer/entitlement';
import { GUIDE_PROGRAM } from '../../shared/offer/guideProgram';
import { readCachedLessons, readCachedReadDays, refreshGuideProgressCache } from '../features/bootcamp/bootcampOfflineCache';
import { guideHint } from './guideHint';
import type { ShowAppToast } from './useAppToasts';

export interface UseGuideHintsInput {
  authToken: string | null;
  /** Null without a signed-in account. */
  profile: UserProfile | null;
  cycle: Cycle | null | undefined;
  logicalToday: string;
  openGuide: () => void;
  showAppToast: ShowAppToast;
  saveLog: (log: DailyLog) => unknown;
}

/** The two places of the guide line (ADR-041 §8) and the lesson it opens. */
export function useGuideHints({ authToken, profile, cycle, logicalToday, openGuide, showAppToast, saveLog }: UseGuideHintsInput) {
  const [requestedGuideDay, setRequestedGuideDay] = useState<number | null>(null);
  const onGuideDayShown = useCallback(() => setRequestedGuideDay(null), []);
  const openLesson = useCallback(
    (day: number) => {
      setRequestedGuideDay(day);
      openGuide();
    },
    [openGuide]
  );

  // The guide's own copy of lessons and marks. Without it (a new device, a pass bought a moment ago)
  // nobody knows what is read, so the line waits for one load instead of naming a lesson at random.
  const canMark = Boolean(profile) && canMarkGuideLessons(resolveOfferStatus(profile ?? {}).guide);
  const hasGuideCopy = canMark && Object.keys(readCachedLessons(GUIDE_PROGRAM.id)).length > 1;
  const [, setLoadedCopies] = useState(0);
  useEffect(() => {
    if (!authToken || !canMark || hasGuideCopy) return;
    let stale = false;
    refreshGuideProgressCache(authToken)
      .then((data) => {
        if (data && !stale) setLoadedCopies((n) => n + 1);
      })
      .catch(() => {
        // Offline: the line stays away; opening the guide or the next start loads it.
      });
    return () => {
      stale = true;
    };
  }, [authToken, canMark, hasGuideCopy]);

  const hintFor = (kind: 'next' | 'hardDay') => {
    if (!hasGuideCopy) return null;
    const read = readCachedReadDays(GUIDE_PROGRAM.id);
    return guideHint(profile, cycle, logicalToday, kind, (day) => read.has(day));
  };
  const next = hintFor('next');
  const guideLesson = next ? { title: next.title, onOpen: () => openLesson(next.day) } : null;

  // No new layer: the line rides the existing toast. A rejected write replaces it with its error.
  const saveAutopsyLog = (log: DailyLog) => {
    const hint = hintFor('hardDay');
    if (hint) {
      showAppToast(`درس «${hint.title}»`, 'info', undefined, { label: 'خواندن', onClick: () => openLesson(hint.day) });
    }
    void saveLog(log);
  };

  return { guideLesson, saveAutopsyLog, requestedGuideDay, onGuideDayShown };
}
