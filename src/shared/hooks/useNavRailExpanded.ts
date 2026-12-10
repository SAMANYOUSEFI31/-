import { useCallback, useEffect, useState } from 'react';
import type { WindowSizeClass } from '../layout/windowSizeClass';

export const NAV_RAIL_EXPANDED_STORAGE_KEY = 'bushido.navRail.expanded';

function readStoredExpanded(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(NAV_RAIL_EXPANDED_STORAGE_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    /* private mode / blocked storage */
  }
  return null;
}

function writeStoredExpanded(value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NAV_RAIL_EXPANDED_STORAGE_KEY, value ? 'true' : 'false');
  } catch {
    /* ignore */
  }
}

/** Default before any user choice: expanded viewport → open labels; medium → collapsed. */
export function defaultRailExpandedForSize(
  sizeClass: Extract<WindowSizeClass, 'medium' | 'expanded'>
): boolean {
  return sizeClass === 'expanded';
}

/**
 * Persisted rail open/closed for medium+ chrome (ADR-018).
 * Storage wins after first toggle; until then size-class default applies.
 */
export function useNavRailExpanded(
  sizeClass: Extract<WindowSizeClass, 'medium' | 'expanded'>
): [boolean, (next: boolean) => void, () => void] {
  const [expanded, setExpandedState] = useState(() => {
    const stored = readStoredExpanded();
    if (stored !== null) return stored;
    return defaultRailExpandedForSize(sizeClass);
  });

  useEffect(() => {
    const stored = readStoredExpanded();
    if (stored !== null) {
      setExpandedState(stored);
      return;
    }
    setExpandedState(defaultRailExpandedForSize(sizeClass));
  }, [sizeClass]);

  const setExpanded = useCallback((next: boolean) => {
    setExpandedState(next);
    writeStoredExpanded(next);
  }, []);

  const toggle = useCallback(() => {
    setExpandedState((prev) => {
      const next = !prev;
      writeStoredExpanded(next);
      return next;
    });
  }, []);

  return [expanded, setExpanded, toggle];
}
