import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PILLAR_COUNT } from '../../../../shared/engine/bushidoCalculations';
import { moveTransition, MOTION_DURATION } from '../../../shared/motion/presets';
import { Landscape, SceneSun } from '../../../shared/components/scene/Landscape';

/** How far the sun climbs above the ridge per pillar, in viewBox units; «روز پیشرو» clears it. */
const RISE_PER_PILLAR = 8;
const MASTERY_RISE = 40;

/**
 * The day hero's non-numeric cue (ADR-039 §hero): the sun clears the ridge as the pillars fill.
 * Decorative only; the title and the progress bar carry the state. The ridges and their unique
 * SVG ids come from the shared scene (`Landscape`, `useId`).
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
    <Landscape
      sky={
        <>
          {halo > 0 ? (
            <g transform={`translate(0 ${-rise})`} className={sunTone}>
              <circle
                key={halo}
                className="ds-hero__halo"
                cx="82"
                cy="76"
                r="23"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                data-testid="day-horizon-halo"
              />
            </g>
          ) : null}
          <motion.g
            initial={false}
            animate={{ y: -rise }}
            transition={moveTransition(MOTION_DURATION.normal, Boolean(reduced))}
            className={sunTone}
          >
            <SceneSun cx={82} cy={76} />
          </motion.g>
        </>
      }
    />
  );
}
