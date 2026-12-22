import { useCallback, useState } from 'react';
import type { Cycle, DailyLog, UserProfile } from '../../shared/types';
import { guideHint } from './guideHint';
import type { ShowAppToast } from './useAppToasts';

export interface UseGuideHintsInput {
  /** Null without a signed-in account. */
  profile: UserProfile | null;
  cycle: Cycle | null | undefined;
  logicalToday: string;
  openGuide: () => void;
  showAppToast: ShowAppToast;
  saveLog: (log: DailyLog) => unknown;
}

/** The two places of the guide line (ADR-041 §8) and the lesson it opens. */
export function useGuideHints({ profile, cycle, logicalToday, openGuide, showAppToast, saveLog }: UseGuideHintsInput) {
  const [requestedGuideDay, setRequestedGuideDay] = useState<number | null>(null);
  const onGuideDayShown = useCallback(() => setRequestedGuideDay(null), []);
  const openLesson = useCallback(
    (day: number) => {
      setRequestedGuideDay(day);
      openGuide();
    },
    [openGuide]
  );

  const today = guideHint(profile, cycle, logicalToday, 'today');
  const guideLesson = today ? { title: today.title, onOpen: () => openLesson(today.day) } : null;

  // No new layer: the line rides the existing toast. A rejected write replaces it with its error.
  const saveAutopsyLog = useCallback(
    (log: DailyLog) => {
      const hint = guideHint(profile, cycle, logicalToday, 'hardDay');
      if (hint) {
        showAppToast(`درس «${hint.title}»`, 'info', undefined, { label: 'خواندن', onClick: () => openLesson(hint.day) });
      }
      void saveLog(log);
    },
    [profile, cycle, logicalToday, showAppToast, saveLog, openLesson]
  );

  return { guideLesson, saveAutopsyLog, requestedGuideDay, onGuideDayShown };
}
