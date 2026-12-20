import { Award, CheckCircle2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { Progress } from '../../../design-system';
import { moveTransition, MOTION_DURATION } from '../../../shared/motion/presets';

/** A second, non-numeric cue: the sun clears the ridge as the four pillars fill. */
function Horizon({ count, mastery }: { count: number; mastery: boolean }) {
  const reduced = useReducedMotion();
  const rise = mastery ? 40 : count * 8;
  return (
    <svg viewBox="0 0 260 128" preserveAspectRatio="xMinYMax meet" aria-hidden="true"
      className="absolute end-0 bottom-0 h-full w-1/2 max-w-80 pointer-events-none text-role-secondary">
      <defs>
        <linearGradient id="mist" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".48" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".04" />
        </linearGradient>
        <linearGradient id="haze">
          <stop offset=".32" stopColor="var(--surface-raised)" stopOpacity="0" />
          <stop offset=".97" stopColor="var(--surface-raised)" />
        </linearGradient>
        <linearGradient id="valley" x2="0" y2="1">
          <stop offset=".72" stopColor="var(--surface-raised)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--surface-raised)" />
        </linearGradient>
        <pattern id="hatching" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 3.5H4" stroke="var(--surface-raised)" />
        </pattern>
        <path id="pine" d="M0 0l-2 8 1-1-3 6 2-1-4 7 4-1-5 7 6-1v5h2v-5l6 1-5-7 4 1-4-7 2 1-3-6 1 1z" />
      </defs>
      <motion.g initial={false} animate={{ y: -rise }} transition={moveTransition(MOTION_DURATION.normal, Boolean(reduced))}
        className={mastery ? 'text-reward' : count === 4 ? 'text-success' : 'text-role-primary'}>
        <circle cx="82" cy="76" r="23" fill="currentColor" opacity=".9" />
        <circle cx="82" cy="76" r="23" fill="url(#hatching)" opacity=".64" />
      </motion.g>
      <path d="M0 52h50m56 12h46M21 40h19m74-7h24" stroke="currentColor" opacity=".24" />
      <path d="M0 74l20-8 18 7 22-11 22 14 10-3 27-16 10 3 18-9 26 16 8-2 38 20 41 12v31H0z"
        fill="var(--surface-raised)" />
      <path d="M0 74l20-8 18 7 22-11 22 14 10-3 27-16 10 3 18-9 26 16 8-2 38 20 41 12v31H0z"
        fill="url(#mist)" opacity=".8" />
      <path d="M0 57l21 11 15 3 18 12 24 7 20 12 40 11 27 15H0z" fill="var(--surface-raised)" />
      <path d="M0 57l21 11 15 3 18 12 24 7 20 12 40 11 27 15H0z" fill="url(#mist)" />
      <path d="M28 124l36-15 28-7 26-14 13-2 34-14 16 7 22 4 57 24v21H28z" fill="var(--surface-overlay)" />
      <path d="M28 124l36-15 28-7 26-14 13-2 34-14 16 7 22 4 57 24v21H28z" fill="url(#mist)" opacity=".52" />
      <g fill="var(--surface-page)">
        <path d="M0 82q26 2 46 14t45 16l77 16H0z" />
        <use href="#pine" transform="translate(6 33) scale(2)" />
        <use href="#pine" transform="translate(23 55) scale(1.4)" />
        <use href="#pine" transform="translate(36 73) scale(.95)" />
        <use href="#pine" transform="translate(47 66) scale(1.25)" />
        <use href="#pine" transform="translate(59 84) scale(.82)" />
        <use href="#pine" transform="translate(69 90) scale(.75)" />
        <use href="#pine" transform="translate(78 96) scale(.6)" />
      </g>
      <path d="M0 0h262v128H0z" fill="url(#haze)" />
      <path d="M0 0h262v128H0z" fill="url(#valley)" />
    </svg>
  );
}

const coach = [
  'از ساده‌ترین پایه شروع کن.',
  'اولین قدم را برداشتی.',
  'نیمی از راه را رفتی.',
  'فقط یک پایه مانده.',
  'هر چهار پایه را انجام دادی.',
];

export function DayStatus({ count, mastery, hasGoals, locked }: {
  count: number;
  mastery: boolean;
  hasGoals: boolean;
  locked: boolean;
}) {
  const complete = count === 4;
  const intent = mastery ? 'reward' : complete ? 'success' : 'neutral';
  const message = locked ? 'این روز فقط برای مرور است.'
    : mastery ? 'پایه و هدف هم‌راستا شدند.'
    : complete && hasGoals ? 'حالا نوبت مأموریت امروز است.'
    : coach[count];
  return (
    <section aria-label="وضعیت روز" className="entity-hero-panel overflow-hidden">
      <div className="relative">
        <Horizon count={count} mastery={mastery} />
        <div role="status" aria-atomic="true" className="relative p-4 sm:px-6 sm:py-8 space-y-1 sm:space-y-2">
          <h2 className="flex items-center gap-2 font-bold text-3xl leading-snug">
            {complete ? (
              mastery
                ? <span className="inline-flex items-center gap-2 text-reward"><Award aria-hidden className="size-6" />روز پیشرو</span>
                : <span className="inline-flex items-center gap-2 text-success"><CheckCircle2 aria-hidden className="size-6" />روز استاندارد</span>
            ) : (
              <span className="font-mono">{toPersianDigits(count)} از {toPersianDigits(4)} پایه</span>
            )}
          </h2>
          <p className="text-sm leading-relaxed text-role-secondary">{message}</p>
        </div>
      </div>
      <div className="px-4 pb-4 sm:px-6 sm:pb-6">
        <div className="relative">
          <Progress value={count} max={4} intent={intent} aria-label="پایه‌های انجام‌شده" />
          <div aria-hidden className="absolute inset-0 flex justify-evenly">
            {[1, 2, 3].map(n => <span key={n} className="w-1 surface-z1" />)}
          </div>
        </div>
      </div>
    </section>
  );
}
