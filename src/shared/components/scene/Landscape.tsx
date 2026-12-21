import React, { useId } from 'react';

/**
 * The product's one landscape (ADR-039 §8, «لحظهٔ امضا»): ridges, mist and pines in a 260×128
 * viewBox, drawn from surface tokens and `currentColor` only. Every signature moment draws on
 * this scene and changes one thing that carries its meaning: the sun on the Battlefield (the day),
 * the trail on «مسیر» (the season), the sun before dawn on the promise screen, the finished trail
 * at dusk on the season-end review. Gradient and symbol ids come from `useId`, so two scenes on one
 * page (or a re-render) never resolve each other's `url(#…)`.
 */

export const SCENE_VIEWBOX = '0 0 260 128';

export interface LandscapeProps {
  /** Drawn behind the ridges (the sun, a glow). */
  sky?: React.ReactNode;
  /** Drawn over the ridges, under the haze (a trail). */
  ground?: React.ReactNode;
  /**
   * The surface the scene sits on; the haze fades the scene into it toward the text side.
   * Default: a hero panel (`--surface-raised`).
   */
  surface?: 'raised' | 'page' | 'nested';
  /** Fade into the surface toward the inline start as well as the bottom (hero panels). */
  fadeStart?: boolean;
  /** `corner`: the scene sits at the end corner (hero). `band`: the whole scene, centred in a wide strip (dialog header). */
  fit?: 'corner' | 'band';
}

export function Landscape({ sky, ground, surface = 'raised', fadeStart = true, fit = 'corner' }: LandscapeProps) {
  const uid = useId().replace(/:/g, '');
  const ids = { mist: `${uid}-mist`, haze: `${uid}-haze`, valley: `${uid}-valley`, pine: `${uid}-pine` };
  const base = surface === 'page' ? 'var(--surface-page)' : surface === 'nested' ? 'var(--surface-nested)' : 'var(--surface-raised)';
  const near = surface === 'page' ? 'var(--surface-raised)' : 'var(--surface-overlay)';
  const shade = surface === 'page' ? 'var(--surface-overlay)' : 'var(--surface-page)';
  return (
    <svg viewBox={SCENE_VIEWBOX} preserveAspectRatio={fit === 'band' ? 'xMidYMax meet' : 'xMinYMax meet'} focusable="false" aria-hidden="true">
      <defs>
        <linearGradient id={ids.mist} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".48" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".04" />
        </linearGradient>
        <linearGradient id={ids.haze}>
          <stop offset=".32" stopColor={base} stopOpacity="0" />
          <stop offset=".97" stopColor={base} />
        </linearGradient>
        <linearGradient id={ids.valley} x2="0" y2="1">
          <stop offset=".72" stopColor={base} stopOpacity="0" />
          <stop offset="1" stopColor={base} />
        </linearGradient>
        <path id={ids.pine} d="M0 0l-2 8 1-1-3 6 2-1-4 7 4-1-5 7 6-1v5h2v-5l6 1-5-7 4 1-4-7 2 1-3-6 1 1z" />
      </defs>
      {sky}
      <path d="M0 52h50m56 12h46M21 40h19m74-7h24" stroke="currentColor" opacity=".24" />
      <path d="M0 74l20-8 18 7 22-11 22 14 10-3 27-16 10 3 18-9 26 16 8-2 38 20 41 12v31H0z" fill={base} />
      <path d="M0 74l20-8 18 7 22-11 22 14 10-3 27-16 10 3 18-9 26 16 8-2 38 20 41 12v31H0z" fill={`url(#${ids.mist})`} opacity=".8" />
      <path d="M0 57l21 11 15 3 18 12 24 7 20 12 40 11 27 15H0z" fill={base} />
      <path d="M0 57l21 11 15 3 18 12 24 7 20 12 40 11 27 15H0z" fill={`url(#${ids.mist})`} />
      <path d="M28 124l36-15 28-7 26-14 13-2 34-14 16 7 22 4 57 24v21H28z" fill={near} />
      <path d="M28 124l36-15 28-7 26-14 13-2 34-14 16 7 22 4 57 24v21H28z" fill={`url(#${ids.mist})`} opacity=".52" />
      <g fill={shade}>
        <path d="M0 82q26 2 46 14t45 16l77 16H0z" />
        <use href={`#${ids.pine}`} transform="translate(6 33) scale(2)" />
        <use href={`#${ids.pine}`} transform="translate(23 55) scale(1.4)" />
        <use href={`#${ids.pine}`} transform="translate(36 73) scale(.95)" />
        <use href={`#${ids.pine}`} transform="translate(47 66) scale(1.25)" />
        <use href={`#${ids.pine}`} transform="translate(59 84) scale(.82)" />
        <use href={`#${ids.pine}`} transform="translate(69 90) scale(.75)" />
        <use href={`#${ids.pine}`} transform="translate(78 96) scale(.6)" />
      </g>
      {ground}
      {fadeStart ? <path d="M0 0h262v128H0z" fill={`url(#${ids.haze})`} /> : null}
      <path d="M0 0h262v128H0z" fill={`url(#${ids.valley})`} />
    </svg>
  );
}

/** The sun disc of every scene: a filled circle with a fine hatch, in `currentColor`. */
export function SceneSun({ cx, cy, r = 23, opacity = 0.9 }: { cx: number; cy: number; r?: number; opacity?: number }) {
  const uid = useId().replace(/:/g, '');
  const hatch = `${uid}-hatch`;
  return (
    <>
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 3.5H4" stroke="var(--surface-raised)" />
        </pattern>
      </defs>
      <circle cx={cx} cy={cy} r={r} fill="currentColor" opacity={opacity} />
      <circle cx={cx} cy={cy} r={r} fill={`url(#${hatch})`} opacity=".64" />
    </>
  );
}
