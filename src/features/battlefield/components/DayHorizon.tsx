import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PILLAR_COUNT } from '../../../../shared/engine/bushidoCalculations';
import { enterTransition, moveTransition, MOTION_DURATION } from '../../../shared/motion/presets';

/** How far the sun climbs above the ridge per pillar, in viewBox units; «روز پیشرو» clears it. */
const RISE_PER_PILLAR = 8;
const MASTERY_RISE = 40;

/**
 * The day hero's non-numeric cue (ADR-039 §hero): the sun clears the ridge as the pillars fill.
 * Decorative only; the title and the progress bar carry the state. Gradient and symbol ids come
 * from `useId`, so two heroes (or a re-render) never resolve each other's `url(#…)`.
 */
/** A rise counts as the user's own only this soon after their last tap (data arriving, a day switch: no halo). */
const ACTION_WINDOW_MS = 1500;

export function DayHorizon({
  pillarsDone,
  mastery,
  lastActionAt = 0,
}: {
  pillarsDone: number;
  mastery: boolean;
  /** `Date.now()` of the user's last tap that can change this day's tier (pillar, goal step, mission). */
  lastActionAt?: number;
}) {
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const ids = { mist: `${uid}-mist`, haze: `${uid}-haze`, valley: `${uid}-valley`, hatch: `${uid}-hatch`, pine: `${uid}-pine` };
  const rise = mastery ? MASTERY_RISE : Math.min(pillarsDone, PILLAR_COUNT) * RISE_PER_PILLAR;
  const tier = mastery ? 'mastery' : pillarsDone >= PILLAR_COUNT ? 'standard' : 'open';
  const sunTone = tier === 'mastery' ? 'text-reward' : tier === 'standard' ? 'text-success' : 'text-role-primary';
  // A one-time halo when the user's own tap lifts the day to a new tier (not on load, not on a day
  // switch, not on the way down, never under reduced motion): felt once, then the panel is calm.
  const previousTier = useRef(tier);
  const [halo, setHalo] = useState(0);
  useEffect(() => {
    const order = { open: 0, standard: 1, mastery: 2 } as const;
    const byUser = Date.now() - lastActionAt < ACTION_WINDOW_MS;
    if (!reduced && byUser && order[tier] > order[previousTier.current]) setHalo((n) => n + 1);
    previousTier.current = tier;
  }, [tier, reduced, lastActionAt]);
  return (
    <svg viewBox="0 0 260 128" preserveAspectRatio="xMinYMax meet" focusable="false">
      <defs>
        <linearGradient id={ids.mist} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".48" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".04" />
        </linearGradient>
        <linearGradient id={ids.haze}>
          <stop offset=".32" stopColor="var(--surface-raised)" stopOpacity="0" />
          <stop offset=".97" stopColor="var(--surface-raised)" />
        </linearGradient>
        <linearGradient id={ids.valley} x2="0" y2="1">
          <stop offset=".72" stopColor="var(--surface-raised)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--surface-raised)" />
        </linearGradient>
        <pattern id={ids.hatch} width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 3.5H4" stroke="var(--surface-raised)" />
        </pattern>
        <path id={ids.pine} d="M0 0l-2 8 1-1-3 6 2-1-4 7 4-1-5 7 6-1v5h2v-5l6 1-5-7 4 1-4-7 2 1-3-6 1 1z" />
      </defs>
      <motion.g
        initial={false}
        animate={{ y: -rise }}
        transition={moveTransition(MOTION_DURATION.normal, Boolean(reduced))}
        className={sunTone}
      >
        {halo > 0 ? (
          <motion.circle
            key={halo}
            cx="82"
            cy="76"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            initial={{ r: 23, opacity: 0.6 }}
            animate={{ r: 44, opacity: 0 }}
            transition={enterTransition(MOTION_DURATION.slower * 2)}
            data-testid="day-horizon-halo"
          />
        ) : null}
        <circle cx="82" cy="76" r="23" fill="currentColor" opacity=".9" />
        <circle cx="82" cy="76" r="23" fill={`url(#${ids.hatch})`} opacity=".64" />
      </motion.g>
      <path d="M0 52h50m56 12h46M21 40h19m74-7h24" stroke="currentColor" opacity=".24" />
      <path d="M0 74l20-8 18 7 22-11 22 14 10-3 27-16 10 3 18-9 26 16 8-2 38 20 41 12v31H0z" fill="var(--surface-raised)" />
      <path d="M0 74l20-8 18 7 22-11 22 14 10-3 27-16 10 3 18-9 26 16 8-2 38 20 41 12v31H0z" fill={`url(#${ids.mist})`} opacity=".8" />
      <path d="M0 57l21 11 15 3 18 12 24 7 20 12 40 11 27 15H0z" fill="var(--surface-raised)" />
      <path d="M0 57l21 11 15 3 18 12 24 7 20 12 40 11 27 15H0z" fill={`url(#${ids.mist})`} />
      <path d="M28 124l36-15 28-7 26-14 13-2 34-14 16 7 22 4 57 24v21H28z" fill="var(--surface-overlay)" />
      <path d="M28 124l36-15 28-7 26-14 13-2 34-14 16 7 22 4 57 24v21H28z" fill={`url(#${ids.mist})`} opacity=".52" />
      <g fill="var(--surface-page)">
        <path d="M0 82q26 2 46 14t45 16l77 16H0z" />
        <use href={`#${ids.pine}`} transform="translate(6 33) scale(2)" />
        <use href={`#${ids.pine}`} transform="translate(23 55) scale(1.4)" />
        <use href={`#${ids.pine}`} transform="translate(36 73) scale(.95)" />
        <use href={`#${ids.pine}`} transform="translate(47 66) scale(1.25)" />
        <use href={`#${ids.pine}`} transform="translate(59 84) scale(.82)" />
        <use href={`#${ids.pine}`} transform="translate(69 90) scale(.75)" />
        <use href={`#${ids.pine}`} transform="translate(78 96) scale(.6)" />
      </g>
      <path d="M0 0h262v128H0z" fill={`url(#${ids.haze})`} />
      <path d="M0 0h262v128H0z" fill={`url(#${ids.valley})`} />
    </svg>
  );
}
