/**
 * Bushido restrained-functional motion presets.
 * Canonical values mirror design-system/tokens.json (08-motion).
 * No spring overshoot — sword-strike enter, clean exit.
 */

/** Duration tokens in seconds for the `motion` library */
export const MOTION_DURATION = {
  none: 0,
  instant: 0.1,
  fast: 0.15,
  normal: 0.2,
  slow: 0.3,
  slower: 0.5,
  stagger: 0.05,
} as const;

/** Cubic-bezier tuples matching CSS custom properties */
export const MOTION_EASE = {
  enter: [0.16, 1, 0.3, 1] as const,
  exit: [0.7, 0, 0.84, 0] as const,
  move: [0.2, 0, 0, 1] as const,
  linear: 'linear' as const,
};

/** Pixel distances for enter/exit translate */
export const MOTION_DISTANCE = {
  sm: 8,
  md: 16,
} as const;

export const MOTION_SCALE = {
  press: 0.97,
  /** Dialogs grow from their trigger (ADR-030 §5); 0.92 makes the origin readable without a "zoom". */
  dialogFrom: 0.92,
  menuFrom: 0.95,
} as const;

export type MotionTransition = {
  duration: number;
  ease: readonly [number, number, number, number] | 'linear';
};

export function enterTransition(
  duration: number = MOTION_DURATION.slow,
  reduced = false
): MotionTransition {
  if (reduced) return { duration: MOTION_DURATION.none, ease: MOTION_EASE.linear };
  return { duration, ease: MOTION_EASE.enter };
}

export function exitTransition(
  duration: number = MOTION_DURATION.normal,
  reduced = false
): MotionTransition {
  if (reduced) return { duration: MOTION_DURATION.none, ease: MOTION_EASE.linear };
  return { duration, ease: MOTION_EASE.exit };
}

export function moveTransition(
  duration: number = MOTION_DURATION.normal,
  reduced = false
): MotionTransition {
  if (reduced) return { duration: MOTION_DURATION.none, ease: MOTION_EASE.linear };
  return { duration, ease: MOTION_EASE.move };
}

/** Centered dialog / modal panel */
export function dialogMotion(reduced = false) {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: enterTransition(MOTION_DURATION.instant, true),
    };
  }
  return {
    initial: { opacity: 0, scale: MOTION_SCALE.dialogFrom },
    animate: { opacity: 1, scale: 1, transition: enterTransition(MOTION_DURATION.slow) },
    exit: { opacity: 0, scale: MOTION_SCALE.dialogFrom, transition: exitTransition(MOTION_DURATION.normal) },
  };
}

/** Bottom sheet (mobile-first) */
export function sheetMotion(reduced = false) {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: enterTransition(MOTION_DURATION.instant, true),
    };
  }
  return {
    initial: { y: '100%' },
    animate: { y: 0, transition: enterTransition(MOTION_DURATION.slow) },
    exit: { y: '100%', transition: exitTransition(MOTION_DURATION.normal) },
  };
}

/** Toast stack item */
export function toastMotion(reduced = false) {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: enterTransition(MOTION_DURATION.instant, true),
    };
  }
  return {
    initial: { opacity: 0, y: MOTION_DISTANCE.md },
    animate: { opacity: 1, y: 0, transition: enterTransition(MOTION_DURATION.normal) },
    exit: { opacity: 0, y: MOTION_DISTANCE.sm, transition: exitTransition(MOTION_DURATION.fast) },
  };
}

/** Backdrop / scrim fade */
export function backdropMotion(reduced = false) {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: enterTransition(MOTION_DURATION.instant, true),
    };
  }
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: enterTransition(MOTION_DURATION.slow) },
    exit: { opacity: 0, transition: exitTransition(MOTION_DURATION.fast) },
  };
}

/** Top-level tab / page swap (fade + short vertical move) */
export function pageMotion(reduced = false) {
  if (reduced) {
    return {
      initial: { opacity: 1 },
      animate: { opacity: 1 },
      exit: { opacity: 1 },
      transition: { duration: MOTION_DURATION.none, ease: MOTION_EASE.linear as 'linear' },
    };
  }
  return {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -6 },
    transition: moveTransition(MOTION_DURATION.normal),
  };
}

/**
 * Horizontal day/sub-tab navigation.
 * `direction > 0` = forward (RTL: enter from inline-start / left),
 * `direction < 0` = back.
 */
export function directionalSlideMotion(direction = 0, reduced = false) {
  if (reduced || direction === 0) {
    return {
      initial: { opacity: reduced ? 1 : 0 },
      animate: { opacity: 1 },
      exit: { opacity: reduced ? 1 : 0 },
      transition: moveTransition(MOTION_DURATION.fast, reduced),
    };
  }
  const enterX = direction > 0 ? -MOTION_DISTANCE.md : MOTION_DISTANCE.md;
  const exitX = direction > 0 ? MOTION_DISTANCE.md : -MOTION_DISTANCE.md;
  return {
    initial: { opacity: 0, x: enterX },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: exitX },
    transition: moveTransition(MOTION_DURATION.fast),
  };
}

/** Shared layout indicator under tabs — no spring overshoot */
export function tabIndicatorTransition(reduced = false): MotionTransition {
  return moveTransition(MOTION_DURATION.normal, reduced);
}

/** One-shot chart series draw / fill — no bounce; reduced = instant */
export function chartDrawTransition(reduced = false): MotionTransition {
  return moveTransition(MOTION_DURATION.slow, reduced);
}

/** Chart tooltip / crosshair — fade only, never zoom or spring */
export function chartTooltipTransition(reduced = false): MotionTransition {
  return enterTransition(MOTION_DURATION.fast, reduced);
}

/** Popover / menu anchored to its trigger (transform-origin set by the caller). */
export function popoverMotion(reduced = false) {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1, transition: enterTransition(MOTION_DURATION.instant, true) },
      exit: { opacity: 0, transition: exitTransition(MOTION_DURATION.instant, true) },
    };
  }
  return {
    initial: { opacity: 0, scale: MOTION_SCALE.menuFrom },
    animate: { opacity: 1, scale: 1, transition: enterTransition(MOTION_DURATION.normal) },
    exit: { opacity: 0, scale: MOTION_SCALE.menuFrom, transition: exitTransition(MOTION_DURATION.fast) },
  };
}
