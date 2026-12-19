/**
 * Offer status — one helper for every place that shows or enforces a paid plan
 * (server guide routes, the guide view, the subscription panel).
 *
 * The Product core (logging, cycles, goals, reviews, history, export, sync) never asks this
 * module anything: no subscription state may gate it (ADR-004, offer.md §1).
 */

export const BOOTCAMP_MONTHLY_PLAN_ID = 'bootcamp_monthly';

/**
 * After the guide ends, every lesson stays readable for this many days (soft landing);
 * marking lessons read closes. Working default inside the 14–30 day band; the final
 * length is an owner decision (offer.md §4).
 */
export const GUIDE_LANDING_DAYS = 14;

/** The subscription panel starts its in-app renewal reminder at this many days left. */
export const RENEWAL_REMINDER_DAYS = 7;

const DAY_MS = 86400000;

/** Which paid plan is active now. */
export type OfferPlan = 'vip' | 'guide' | 'none';

/**
 * Guide access:
 * - `full`: every lesson readable, lessons can be marked read;
 * - `landing`: every lesson still readable for GUIDE_LANDING_DAYS after the end, marking closed;
 * - `preview`: only preview lessons (day 1) and the rules.
 */
export type GuideAccess = 'full' | 'landing' | 'preview';

export interface OfferStatusInput {
  isVip?: boolean | null;
  vipExpiresAt?: string | Date | null;
  bootcampExpiresAt?: string | Date | null;
  now?: Date;
}

export interface OfferStatus {
  plan: OfferPlan;
  /** End of the active plan; when nothing is active, end of the last guide access (or null). */
  endsAt: string | null;
  /** Whole days until `endsAt` while a plan is active (rounded up), else null. */
  daysLeft: number | null;
  /** Active plan with RENEWAL_REMINDER_DAYS or fewer days left. */
  endingSoon: boolean;
  guide: GuideAccess;
  /** Last day of the soft landing (only while `guide === 'landing'`). */
  landingEndsAt: string | null;
  landingDaysLeft: number | null;
}

function toTime(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const t = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

function daysUntil(targetMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((targetMs - nowMs) / DAY_MS));
}

export function resolveOfferStatus(input: OfferStatusInput): OfferStatus {
  const nowMs = (input.now ?? new Date()).getTime();
  const vipExp = toTime(input.vipExpiresAt);
  const bootExp = toTime(input.bootcampExpiresAt);
  const vipActive = Boolean(input.isVip) && (vipExp === null || vipExp > nowMs);
  const guideActive = bootExp !== null && bootExp > nowMs;

  if (vipActive) {
    return {
      plan: 'vip',
      endsAt: vipExp === null ? null : new Date(vipExp).toISOString(),
      daysLeft: vipExp === null ? null : daysUntil(vipExp, nowMs),
      endingSoon: vipExp !== null && daysUntil(vipExp, nowMs) <= RENEWAL_REMINDER_DAYS,
      guide: 'full',
      landingEndsAt: null,
      landingDaysLeft: null,
    };
  }

  if (guideActive) {
    const left = daysUntil(bootExp, nowMs);
    return {
      plan: 'guide',
      endsAt: new Date(bootExp).toISOString(),
      daysLeft: left,
      endingSoon: left <= RENEWAL_REMINDER_DAYS,
      guide: 'full',
      landingEndsAt: null,
      landingDaysLeft: null,
    };
  }

  // Nothing active: the landing starts from the last moment guide access existed
  // (a VIP plan always carried the guide with it).
  const ends = [bootExp, Boolean(input.isVip) ? vipExp : null].filter((t): t is number => t !== null);
  const lastEnd = ends.length ? Math.max(...ends) : null;
  const landingEnd = lastEnd === null ? null : lastEnd + GUIDE_LANDING_DAYS * DAY_MS;
  const inLanding = landingEnd !== null && landingEnd > nowMs;

  return {
    plan: 'none',
    endsAt: lastEnd === null ? null : new Date(lastEnd).toISOString(),
    daysLeft: null,
    endingSoon: false,
    guide: inLanding ? 'landing' : 'preview',
    landingEndsAt: inLanding ? new Date(landingEnd).toISOString() : null,
    landingDaysLeft: inLanding ? daysUntil(landingEnd, nowMs) : null,
  };
}

/** Lesson reading: full and landing read every lesson; preview reads only preview lessons. */
export function canReadGuideDay(access: GuideAccess, isPreviewDay: boolean): boolean {
  return access !== 'preview' || isPreviewDay;
}

/** Marking a lesson read is open only while a plan is active (server enforces the same). */
export function canMarkGuideLessons(access: GuideAccess): boolean {
  return access === 'full';
}
