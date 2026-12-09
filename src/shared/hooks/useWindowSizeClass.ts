import { useEffect, useState } from 'react';
import {
  BREAKPOINT_LG_PX,
  BREAKPOINT_MD_PX,
  COMPACT_LANDSCAPE_MAX_HEIGHT_PX,
  resolveWindowSizeClass,
  type WindowSizeClass,
} from '../layout/windowSizeClass';

function readPointerCoarse(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

function readSizeClass(): WindowSizeClass {
  if (typeof window === 'undefined') {
    return 'compact';
  }
  const orientation: 'portrait' | 'landscape' =
    window.matchMedia('(orientation: landscape)').matches ? 'landscape' : 'portrait';
  return resolveWindowSizeClass({
    width: window.innerWidth,
    height: window.innerHeight,
    pointerCoarse: readPointerCoarse(),
    orientation,
  });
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

    // breakpoint-md = 768px · breakpoint-lg = 1024px · compact-landscape height
    const mqMd = window.matchMedia(`(min-width: ${BREAKPOINT_MD_PX}px)`);
    const mqLg = window.matchMedia(`(min-width: ${BREAKPOINT_LG_PX}px)`);
    const mqLandscape = window.matchMedia('(orientation: landscape)');
    const mqCoarse = window.matchMedia('(pointer: coarse)');
    const mqShortLandscape = window.matchMedia(
      `(max-height: ${COMPACT_LANDSCAPE_MAX_HEIGHT_PX}px) and (orientation: landscape)`
    );

    const targets = [mqMd, mqLg, mqLandscape, mqCoarse, mqShortLandscape];
    for (const mq of targets) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', sync);
      } else {
        // Safari < 14
        mq.addListener(sync);
      }
    }
    window.addEventListener('resize', sync);

    sync();

    return () => {
      for (const mq of targets) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', sync);
        } else {
          mq.removeListener(sync);
        }
      }
      window.removeEventListener('resize', sync);
    };
  }, []);

  return sizeClass;
}
