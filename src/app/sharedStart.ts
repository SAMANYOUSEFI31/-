import { useEffect, useState } from 'react';
import type { Cycle } from '../../shared/types';
import { hasOwnSeason, parseSharedStart, SHARED_START_PARAM } from '../../shared/engine/sharedStart';
import { latestSeasonStartDate } from '../../shared/engine/dayEditWindow';
import { addDaysToDate, formatDateISO } from '../../shared/utils/dateUtils';
import { safeGetLocalStorage, safeRemoveLocalStorage, safeSetLocalStorage } from '../sync/storageCore';

/**
 * localStorage, not sessionStorage: sign-in sends people to their SMS, and the page (inside
 * Instagram, the whole tab) may be gone when they return (ADR-051 §2). Not the form's draft: a
 * guest's draft does not follow the account.
 */
const KEY = 'bushido_shared_start';
const KEEP_DAYS = 30;

/** Takes «?start=» off the address, keeps a usable date, and returns the one kept. */
export function takeSharedStart(today = formatDateISO(new Date())): string | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  if (url.searchParams.has(SHARED_START_PARAM)) {
    const date = parseSharedStart(url.search);
    url.searchParams.delete(SHARED_START_PARAM);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    if (date && date <= latestSeasonStartDate(today, [])) {
      safeSetLocalStorage(KEY, JSON.stringify({ date, savedOn: today }));
    }
  }
  try {
    const kept = JSON.parse(safeGetLocalStorage(KEY) || 'null');
    if (typeof kept?.date === 'string' && addDaysToDate(kept.savedOn, KEEP_DAYS) >= today) return kept.date;
  } catch {
    // unreadable: same as none
  }
  safeRemoveLocalStorage(KEY);
  return null;
}

export function clearSharedStart(): void {
  safeRemoveLocalStorage(KEY);
}

/**
 * The start date a shared link brought (ADR-052 §۷). It goes once the account has a season the
 * server holds: the one made with it, or one it already had. A season still waiting to be sent does
 * not count, so a refused one keeps the date.
 */
export function useSharedStart(options: { isSignedIn: boolean; cycles: Cycle[]; logicalToday: string }): string | null {
  const { isSignedIn, cycles, logicalToday } = options;
  // Read during the first render: the shell routing cleans the address in its first effect.
  const [date, setDate] = useState(() => takeSharedStart());

  useEffect(() => {
    if (!date || !isSignedIn || !hasOwnSeason(cycles.filter((c) => c.isSynced !== false), logicalToday)) return;
    clearSharedStart();
    setDate(null);
  }, [date, isSignedIn, cycles, logicalToday]);

  return date;
}
