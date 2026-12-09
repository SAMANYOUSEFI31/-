/**
 * Window size class contract for Bushido Adaptive Shell.
 * Pixel thresholds mirror design-system tokens:
 *   breakpoint-md = 768px · breakpoint-lg = 1024px
 * (CSS variables cannot be read inside @media; keep literals + token comments in sync.)
 */

export type WindowSizeClass = 'compact' | 'medium' | 'expanded';

/** `breakpoint-md` */
export const BREAKPOINT_MD_PX = 768;

/** `breakpoint-lg` */
export const BREAKPOINT_LG_PX = 1024;

/** `breakpoint-sm` — documented for consumers; not a size-class threshold */
export const BREAKPOINT_SM_PX = 640;

/** `breakpoint-xl` */
export const BREAKPOINT_XL_PX = 1280;

/** `breakpoint-2xl` / `layout-shell-max` */
export const BREAKPOINT_2XL_PX = 1536;

/** Coarse + landscape short viewport stays compact (thumb reach / content first). */
export const COMPACT_LANDSCAPE_MAX_HEIGHT_PX = 500;

export interface WindowSizeClassInput {
  width: number;
  height: number;
  pointerCoarse?: boolean;
  orientation?: 'portrait' | 'landscape';
}

/**
 * Pure resolver — unit-testable without DOM.
 * Compact landscape override only applies when pointer is coarse.
 */
export function resolveWindowSizeClass(input: WindowSizeClassInput): WindowSizeClass {
  const width = Number.isFinite(input.width) ? input.width : 0;
  const height = Number.isFinite(input.height) ? input.height : 0;
  const isLandscape =
    input.orientation === 'landscape' ||
    (input.orientation !== 'portrait' && width > height);

  if (
    input.pointerCoarse &&
    isLandscape &&
    height > 0 &&
    height <= COMPACT_LANDSCAPE_MAX_HEIGHT_PX
  ) {
    return 'compact';
  }

  if (width < BREAKPOINT_MD_PX) {
    return 'compact';
  }

  if (width < BREAKPOINT_LG_PX) {
    return 'medium';
  }

  return 'expanded';
}

export function prefersBottomNavigation(sizeClass: WindowSizeClass): boolean {
  return sizeClass === 'compact';
}

export function prefersNavigationRail(sizeClass: WindowSizeClass): boolean {
  return sizeClass === 'medium' || sizeClass === 'expanded';
}

export function prefersOverlaySheet(sizeClass: WindowSizeClass): boolean {
  return sizeClass === 'compact';
}

export function prefersCenteredDialog(sizeClass: WindowSizeClass): boolean {
  return sizeClass === 'medium' || sizeClass === 'expanded';
}
