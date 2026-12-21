import React from 'react';
import type { SeasonDayState } from '../../../../shared/engine/seasonDays';
import { Landscape, SceneSun } from './Landscape';

/**
 * The season as a trail up the ridge (ADR-039 §8): the same landscape as the Battlefield hero,
 * with the season's days as steps on a switchback path from the valley to the pass. Walked days
 * are a solid line, the rest a faint dashed one; a standard day leaves a green bead, a «روز پیشرو»
 * an amber one (no bead for other days: the line already says they were walked). Today is a ring.
 * Decorative (aria-hidden); the hero title and bar carry the state.
 *
 * Moments on the same scene:
 * - `season` (the «مسیر» hero): the trail so far; the sun waits over the pass.
 * - `predawn` (the promise screen): nothing walked yet, the sun still under the ridge.
 * - `dusk` (the season-end review): the whole trail walked, the sun low on the far side.
 */

/** Switchbacks from the valley floor to the pass, in scene units (viewBox 260×128). */
export const TRAIL_WAYPOINTS: ReadonlyArray<readonly [number, number]> = [
  [10, 126], [60, 118], [32, 108], [78, 100], [54, 91], [96, 84], [82, 76], [119, 58],
];

/** `count` points spread evenly (by length) along the trail; the first at the foot, the last at the pass. */
export function trailPoints(count: number): Array<[number, number]> {
  if (count <= 0) return [];
  const segs = TRAIL_WAYPOINTS.slice(1).map((p, i) => {
    const a = TRAIL_WAYPOINTS[i];
    return { a, b: p, len: Math.hypot(p[0] - a[0], p[1] - a[1]) };
  });
  const total = segs.reduce((s, g) => s + g.len, 0);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    let at = count === 1 ? total : (total * i) / (count - 1);
    let seg = segs[0];
    for (const g of segs) {
      seg = g;
      if (at <= g.len) break;
      at -= g.len;
    }
    const t = seg.len === 0 ? 0 : Math.min(1, at / seg.len);
    out.push([
      Math.round((seg.a[0] + (seg.b[0] - seg.a[0]) * t) * 10) / 10,
      Math.round((seg.a[1] + (seg.b[1] - seg.a[1]) * t) * 10) / 10,
    ]);
  }
  return out;
}

const toPath = (pts: Array<[number, number]>) => (pts.length ? `M${pts.map((p) => `${p[0]} ${p[1]}`).join('L')}` : '');

export type SeasonTrailMoment = 'season' | 'predawn' | 'dusk';

export interface SeasonTrailProps {
  /** One entry per season day, in order (seasonDays.ts). Ignored for `predawn`. */
  days?: ReadonlyArray<{ state: SeasonDayState; isToday?: boolean }>;
  moment?: SeasonTrailMoment;
  /** The surface the scene fades into. */
  surface?: 'raised' | 'page' | 'nested';
  fadeStart?: boolean;
  fit?: 'corner' | 'band';
}

export function SeasonTrail({ days = [], moment = 'season', surface = 'raised', fadeStart = true, fit = 'corner' }: SeasonTrailProps) {
  const steps = moment === 'predawn' ? 30 : Math.max(days.length, 2);
  const pts = trailPoints(steps);
  // The walked part ends at today (or at the last past day); the whole trail at dusk.
  const todayIndex = days.findIndex((d) => d.isToday);
  const lastPast = days.reduce((last, d, i) => (d.state !== 'future' ? i : last), -1);
  const walkedTo = moment === 'dusk' ? pts.length - 1 : moment === 'predawn' ? -1 : todayIndex >= 0 ? todayIndex : lastPast;
  const walked = walkedTo >= 0 ? pts.slice(0, walkedTo + 1) : [];
  const ahead = pts.slice(Math.max(0, walkedTo));
  const beadR = steps > 45 ? 1.4 : 2;
  const sun =
    moment === 'predawn' ? (
      <g className="text-role-primary">
        <SceneSun cx={124} cy={78} r={20} opacity={0.55} />
      </g>
    ) : moment === 'dusk' ? (
      <g className="text-role-secondary">
        <SceneSun cx={176} cy={62} r={16} opacity={0.7} />
      </g>
    ) : (
      <g className="text-role-primary">
        <SceneSun cx={128} cy={40} r={13} opacity={0.5} />
      </g>
    );
  const ground = (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {ahead.length > 1 ? (
        <path d={toPath(ahead)} className="text-role-primary" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.2" strokeDasharray="2 3" />
      ) : null}
      {walked.length > 1 ? (
        <path d={toPath(walked)} className="text-role-primary" stroke="currentColor" strokeOpacity=".75" strokeWidth="1.8" />
      ) : null}
      {moment !== 'predawn'
        ? days.map((d, i) => {
            if (i >= pts.length) return null;
            const tone = d.state === 'mastery' ? 'text-reward' : d.state === 'standard' ? 'text-success' : null;
            return tone ? <circle key={i} cx={pts[i][0]} cy={pts[i][1]} r={beadR} fill="currentColor" className={tone} /> : null;
          })
        : null}
      {moment === 'season' && todayIndex >= 0 && todayIndex < pts.length ? (
        <circle cx={pts[todayIndex][0]} cy={pts[todayIndex][1]} r={2.8} className="text-role-primary" stroke="currentColor" strokeWidth="1.2" />
      ) : null}
      {moment === 'dusk' ? (
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.8} className="text-role-primary" stroke="currentColor" strokeWidth="1.2" />
      ) : null}
    </g>
  );
  return <Landscape sky={sun} ground={ground} surface={surface} fadeStart={fadeStart} fit={fit} />;
}
