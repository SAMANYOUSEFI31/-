import { useEffect, useState } from 'react';
import {
  BREAKPOINT_LG_PX,
  BREAKPOINT_MD_PX,
  COMPACT_LANDSCAPE_MAX_HEIGHT_PX,
  shellClassForMedia,
  type WindowSizeClass,
} from '../layout/windowSizeClass';

const medium = `(min-width: ${BREAKPOINT_MD_PX}px)`;
const expanded = `(min-width: ${BREAKPOINT_LG_PX}px)`;
const shortTouchLandscape = `(pointer: coarse) and (orientation: landscape) and (max-height: ${COMPACT_LANDSCAPE_MAX_HEIGHT_PX}px)`;

function readSizeClass(): WindowSizeClass {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'compact';
  }
  // Mobile innerWidth can include overflowing content or rounding. CSS media queries do not.
  return shellClassForMedia(
    window.matchMedia(medium).matches,
    window.matchMedia(expanded).matches,
    window.matchMedia(shortTouchLandscape).matches
  );
}

/**
 * Live window size class for Adaptive Shell (compact | medium | expanded).
 * Subscribes to width, orientation, and pointer media queries that mirror token thresholds.
 */
export function useWindowSizeClass(): WindowSizeClass {
  const [sizeClass, setSizeClass] = useState<WindowSizeClass>(() => readSizeClass());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const sync = () => {
      setSizeClass(readSizeClass());
    };

    const targets = [medium, expanded, shortTouchLandscape].map(query => window.matchMedia(query));
    for (const mq of targets) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', sync);
      } else {
        // Safari < 14
        mq.addListener(sync);
      }
    }
    sync();

    return () => {
      for (const mq of targets) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', sync);
        } else {
          mq.removeListener(sync);
        }
      }
    };
  }, []);

  return sizeClass;
}
