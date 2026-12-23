import { useCallback, useEffect, useState } from 'react';
import { safeGetLocalStorage, safeSetLocalStorage } from '../../sync/storageUtils';

/**
 * «بعداً» of a season's review card: hidden on this device until the stored time. One key per
 * season (`<prefix><cycleId>`); the prefixes are wiped on logout (sync/logoutWipe.ts).
 */
export type ReviewSnoozePrefix = 'bushido_weekly_snooze_' | 'bushido_cycle_end_snooze_';

export function useReviewSnooze(
  prefix: ReviewSnoozePrefix,
  cycleId: string | undefined,
  logicalToday: string
): { until: string | null; snooze: (hours: number) => void } {
  const key = `${prefix}${cycleId || 'none'}`;
  const [until, setUntil] = useState<string | null>(() => safeGetLocalStorage(key));

  useEffect(() => {
    setUntil(safeGetLocalStorage(key));
  }, [key, logicalToday]);

  const snooze = useCallback(
    (hours: number) => {
      const next = new Date(Date.now() + hours * 3600 * 1000).toISOString();
      safeSetLocalStorage(key, next);
      setUntil(next);
    },
    [key]
  );

  return { until, snooze };
}

export function isSnoozed(until: string | null, nowMs: number): boolean {
  return Boolean(until) && nowMs < Date.parse(until as string);
}
