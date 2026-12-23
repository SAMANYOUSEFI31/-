/**
 * Cycle Pass — the one place that decides what a paid pass grants (ADR-047, offer.md).
 *
 * Model: a pass is a number of season months. The first month of the first season is free; every
 * other month is opened from the pass, and an opened month stays open to its last day. Three
 * writes ask here and may answer 402: starting a season, opening a season's next month
 * (`POST /api/cycles/:id/continue`) and creating a goal. Nothing else is ever gated: logging any
 * day, ticking goals, reviews, history, sync, export and account deletion read nothing from this
 * module (tests/contracts/core-never-gated.test.ts). A pass also opens every guide lesson.
 *
 * Every function here is pure; the server (`server/offer/passGate.ts`, `server/db/seasonLedger.ts`)
 * and every client screen call the same functions (One Base). Only the server writes months.
 */

import type { Cycle } from '../types';
import { addDaysToDate, civilDateInTimeZone, daysBetween, MAX_NIGHT_OWL_CUTOFF_HOUR } from '../utils/dateUtils';
import { STREAK_BREATHER_DAYS } from '../engine/bushidoCalculations';
import { isReservedSampleCycleId } from '../engine/sampleData';
import {
  hasSeasonMonths,
  SEASON_MONTH_DAYS,
  SEASON_MONTHS,
  seasonMonthEnd,
  seasonMonthStart,
} from '../engine/seasonMonths';

/** The free window: this many calendar days from the first season's start (ADR-047 §4). */
export const FREE_SEASON_DAYS = SEASON_MONTH_DAYS;

/**
 * After the last opened month ends, every lesson stays readable for this many days (soft landing);
 * marking lessons read closes. Working default inside the 14–30 day band (offer.md §4).
 */
export const GUIDE_LANDING_DAYS = 14;

/** The pass panel starts its in-app renewal reminder at this many days left. */
export const RENEWAL_REMINDER_DAYS = 7;

/**
 * A month opened from the pass goes back to it when the season is closed or deleted before this many
 * of its days have passed. The month review comes on the month's first day, so without it a person
 * who paid ahead would lose a month by answering «بستن فصل» there.
 */
export const MONTH_RETURN_DAYS = 3;

/** A purchase opens the running season only this many days after its open part ended (ADR-047 §2). */
export const AUTO_OPEN_GAP_DAYS = STREAK_BREATHER_DAYS;

/** HTTP 402 code for a write that needs a pass month. */
export const PASS_REQUIRED = 'PASS_REQUIRED' as const;

export const PASS_REQUIRED_MESSAGES_FA = {
  cycle: 'ماه رایگان استفاده شده است؛ فصل تازه با گذرنامهٔ فصل باز می‌شود. همهٔ سوابق و ثبت روزها همچنان در دسترس‌اند.',
  month: 'ماه بعدی این فصل با گذرنامهٔ فصل باز می‌شود. ثبت روزها، مرور و سوابق همچنان باز است.',
  goalSeasonFirst: 'هدف تازه کنار یک فصل ساخته می‌شود؛ ماه اول فصل اول رایگان است و هدف‌هایش هم رایگان‌اند.',
  goal: 'هدف تازه یک فصل باز می‌خواهد. ادامهٔ فصل یا فصل تازه با گذرنامهٔ فصل باز می‌شود. تیک اهداف فعلی، مرور و سوابق همچنان باز است.',
} as const;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** UTC-12 and the latest night-owl cutoff: how long after 00:00 UTC a calendar day can still begin. */
const LAST_DAY_START_MS = (12 + MAX_NIGHT_OWL_CUTOFF_HOUR) * HOUR_MS;

/**
 * The day every gate judges by, on server and client alike: the earliest logical today anywhere on
 * Earth (westernmost zone, latest night-owl cutoff). It comes from the judging machine's own clock,
 * never from a day the device sends, and no zone or cutoff can close a window early.
 */
export function passGateToday(nowMs: number = Date.now()): string {
  return civilDateInTimeZone(new Date(nowMs - MAX_NIGHT_OWL_CUTOFF_HOUR * HOUR_MS), 'Etc/GMT+12');
}

/** The instant `day` is over for everyone (passGateToday moves past it): how a last day is stored. */
export function endOfPassDay(day: string): string {
  return new Date(Date.parse(`${addDaysToDate(day, 1)}T00:00:00Z`) + LAST_DAY_START_MS).toISOString();
}

/** Inverse of endOfPassDay. */
function passDayOf(endMs: number): string {
  return new Date(endMs - LAST_DAY_START_MS - 1).toISOString().slice(0, 10);
}

/** Pass fields as stored on the user (server) and copied to the profile (client). */
export interface PassFields {
  passPlanId?: string | null;
  /** Season months bought and not opened yet. */
  passMonthsLeft?: number | null;
  /** The instant the last month opened from a pass ends (endOfPassDay). */
  passExpiresAt?: string | Date | null;
  /** Last day (YYYY-MM-DD) of the free window; null until the first season starts. */
  freeSeasonEndsOn?: string | null;
}

/** none = never had a pass; active = months left or an opened month still running; ended = neither. */
export type PassState = 'none' | 'active' | 'ended';

/**
 * Guide access:
 * - `full`: every lesson readable, lessons can be marked read;
 * - `landing`: every lesson still readable for GUIDE_LANDING_DAYS after the end, marking closed;
 * - `preview`: only preview lessons (day 1) and the rules.
 */
export type GuideAccess = 'full' | 'landing' | 'preview';

export interface OfferStatus {
  pass: PassState;
  planId: string | null;
  /** Season months still to open. */
  monthsLeft: number;
  /** Last day (YYYY-MM-DD) of the last month a pass opened; null when none was opened. */
  openThrough: string | null;
  /** Days from today to `openThrough` (0 on that day); null when it is over or there is none. */
  daysLeft: number | null;
  /** No months left and RENEWAL_REMINDER_DAYS or fewer days to the end of the last opened month. */
  endingSoon: boolean;
  guide: GuideAccess;
  /** Last day of the soft landing (only while `guide === 'landing'`). */
  landingEndsOn: string | null;
  landingDaysLeft: number | null;
}

/** Stored months as a safe whole number (a missing or malformed value is never a month). */
export function passMonthsLeft(fields: Pick<PassFields, 'passMonthsLeft'>): number {
  const n = Number(fields.passMonthsLeft ?? 0);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

export function resolveOfferStatus(fields: PassFields, now: Date = new Date()): OfferStatus {
  const nowMs = now.getTime();
  const today = passGateToday(nowMs);
  const monthsLeft = passMonthsLeft(fields);
  const endMs = fields.passExpiresAt ? new Date(fields.passExpiresAt).getTime() : NaN;
  const openThrough = Number.isFinite(endMs) ? passDayOf(endMs) : null;
  const running = Number.isFinite(endMs) && endMs > nowMs;
  const daysLeft = running && openThrough ? Math.max(0, daysBetween(today, openThrough)) : null;
  const base = { planId: fields.passPlanId ?? null, monthsLeft, openThrough, daysLeft, landingEndsOn: null, landingDaysLeft: null };

  if (monthsLeft > 0 || running) {
    return {
      ...base, pass: 'active', guide: 'full',
      endingSoon: monthsLeft === 0 && daysLeft !== null && daysLeft <= RENEWAL_REMINDER_DAYS,
    };
  }
  if (!openThrough) {
    return { ...base, pass: fields.passPlanId ? 'ended' : 'none', guide: 'preview', endingSoon: false };
  }
  const landingEndsOn = addDaysToDate(openThrough, GUIDE_LANDING_DAYS);
  const inLanding = endMs + GUIDE_LANDING_DAYS * DAY_MS > nowMs;
  return {
    ...base, pass: 'ended', endingSoon: false,
    guide: inLanding ? 'landing' : 'preview',
    landingEndsOn: inLanding ? landingEndsOn : null,
    landingDaysLeft: inLanding ? Math.max(0, daysBetween(today, landingEndsOn)) : null,
  };
}

/** The pass is the user's: months left, or a month it opened still running. */
export function hasUsablePass(status: OfferStatus): boolean {
  return status.pass === 'active';
}

/** Lesson reading: full and landing read every lesson; preview reads only preview lessons. */
export function canReadGuideDay(access: GuideAccess, isPreviewDay: boolean): boolean {
  return access !== 'preview' || isPreviewDay;
}

/** Marking a lesson read is open only while a pass is usable (server enforces the same). */
export function canMarkGuideLessons(access: GuideAccess): boolean {
  return access === 'full';
}

/* ------------------------------------------------------------------------------------------
 * Season months. A season holds its months in order: the free first month (when it started inside
 * the free window), then `passMonths` months taken from the pass.
 * ---------------------------------------------------------------------------------------- */

type SeasonLike = Pick<Cycle, 'id' | 'startDate' | 'endDate'> &
  Partial<Pick<Cycle, 'lengthDays' | 'endedEarlyAt' | 'reportRead' | 'isArchived' | 'passMonths'>>;

const realSeasons = <T extends { id: string }>(seasons: readonly T[]): T[] =>
  seasons.filter((c) => !isReservedSampleCycleId(c.id));

function startsInFreeWindow(startDate: string, freeSeasonEndsOn: string | null | undefined): boolean {
  return Boolean(freeSeasonEndsOn) && startDate <= freeSeasonEndsOn!;
}

/** Months of the grid the season holds, counting a cut-short free month as a whole one. */
export function monthsHeld(season: SeasonLike, freeSeasonEndsOn: string | null | undefined): number {
  const counted = (startsInFreeWindow(season.startDate, freeSeasonEndsOn) ? 1 : 0) + (season.passMonths ?? 0);
  // Seasons from before months existed carry no count; their open range is what they hold.
  const wholeMonths = Math.floor((daysBetween(season.startDate, season.endDate) + 1) / SEASON_MONTH_DAYS);
  return Math.min(SEASON_MONTHS, Math.max(counted, wholeMonths));
}

/** The most months (from `wanted` down to `least`) whose range meets no other season; null = none. */
function fittingMonths(
  startDate: string, held: number, wanted: number, least: number, others: readonly SeasonLike[]
): number | null {
  for (let n = wanted; n >= least; n--) {
    const end = seasonMonthEnd(startDate, held + n);
    if (!others.some((o) => startDate <= o.endDate && end >= o.startDate)) return n;
  }
  return null;
}

/** `season_first`: no season yet and no pass; the free first month opens goals, not a purchase. */
export type PassGateReason = 'free_season_used' | 'months_needed' | 'season_first';

export type SeasonStartDecision =
  | {
      allowed: true;
      /** Last open day; the server writes this, whatever range the request names. */
      endDate: string;
      /** Months taken from the pass. */
      passMonths: number;
      /** The free window after this start. */
      freeSeasonEndsOn: string | null;
    }
  | { allowed: false; reason: PassGateReason };

/**
 * A new season: the free month (first start, or a fresh start inside the free window) plus as many
 * pass months as fit, up to three. A free restart without a pass opens only to the window's end; the
 * window can only move earlier (a season started before the planned first one), never later.
 */
export function decideSeasonStart(input: {
  fields: PassFields;
  seasons: readonly SeasonLike[];
  startDate: string;
}): SeasonStartDecision {
  const { startDate } = input;
  const window = input.fields.freeSeasonEndsOn ?? null;
  const seasons = realSeasons(input.seasons);
  const firstMonthEnd = seasonMonthEnd(startDate, 1);
  // Starting before a planned free season would make two free months of one window.
  const windowInUse =
    window !== null && firstMonthEnd < window && seasons.some((c) => c.startDate <= window && c.endDate > firstMonthEnd);
  const free = window === null || (startsInFreeWindow(startDate, window) && !windowInUse);
  const held = free ? 1 : 0;
  const wanted = Math.min(SEASON_MONTHS - held, passMonthsLeft(input.fields));
  if (!free && wanted === 0) return { allowed: false, reason: 'free_season_used' };

  // Nothing fits → keep the least; the caller's overlap check names the season in the way.
  const least = free ? 0 : 1;
  const passMonths = fittingMonths(startDate, held, wanted, least, seasons) ?? least;
  const nextWindow = !free ? window : window === null || firstMonthEnd < window ? firstMonthEnd : window;
  const endDate = passMonths === 0 ? nextWindow! : seasonMonthEnd(startDate, held + passMonths);
  return { allowed: true, endDate, passMonths, freeSeasonEndsOn: nextWindow };
}

/** Why a season cannot grow, when a pass would not help. */
export type MonthRefusal = 'complete' | 'ended_early' | 'month_passed' | 'blocked';

export const MONTH_REFUSAL_MESSAGES_FA: Record<MonthRefusal, string> = {
  complete: 'هر سه ماه این فصل باز است.',
  ended_early: 'این فصل زودتر بسته شده است؛ اول «بازگشت به فصل» را بزن.',
  month_passed: 'زمان ماه بعدی این فصل گذشته است؛ حالا فصل تازه شروع کن.',
  blocked: 'فصل دیگری در همین روزهاست؛ ماه بعدی این فصل جا ندارد.',
};

export type SeasonContinueDecision =
  | { allowed: true; endDate: string; passMonths: number }
  | { allowed: false; reason: MonthRefusal | 'months_needed' };

/**
 * Opening the next month of the same season, with every further month the pass still holds. The
 * days between the open end and today stay in the season; once the next month itself is over only a
 * new season is possible (ADR-047 §2). `today` is passGateToday().
 */
export function decideSeasonContinue(input: {
  season: SeasonLike;
  seasons: readonly SeasonLike[];
  fields: PassFields;
  today: string;
}): SeasonContinueDecision {
  const { season, fields, today } = input;
  if (season.endedEarlyAt) return { allowed: false, reason: 'ended_early' };
  const held = monthsHeld(season, fields.freeSeasonEndsOn);
  if (!hasSeasonMonths(season) || held >= SEASON_MONTHS) return { allowed: false, reason: 'complete' };
  if (today > seasonMonthEnd(season.startDate, held + 1)) return { allowed: false, reason: 'month_passed' };
  const others = realSeasons(input.seasons).filter((c) => c.id !== season.id);
  if (fittingMonths(season.startDate, held, 1, 1, others) === null) return { allowed: false, reason: 'blocked' };
  const wanted = Math.min(SEASON_MONTHS - held, passMonthsLeft(fields));
  if (wanted === 0) return { allowed: false, reason: 'months_needed' };
  const passMonths = fittingMonths(season.startDate, held, wanted, 1, others)!;
  return { allowed: true, endDate: seasonMonthEnd(season.startDate, held + passMonths), passMonths };
}

/**
 * The season a purchase opens at once: the running one, else the next to start. A season the user
 * has closed, or whose open part ended more than AUTO_OPEN_GAP_DAYS ago, is left to their choice.
 */
export function seasonToOpenOnPurchase<T extends SeasonLike>(
  seasons: readonly T[],
  fields: PassFields,
  today: string
): { season: T; endDate: string; passMonths: number } | null {
  const candidates = realSeasons(seasons)
    .filter((c) => !c.reportRead && !c.isArchived && today <= addDaysToDate(c.endDate, AUTO_OPEN_GAP_DAYS))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  for (const season of candidates) {
    const decision = decideSeasonContinue({ season, seasons, fields, today });
    if (decision.allowed) return { season, endDate: decision.endDate, passMonths: decision.passMonths };
  }
  return null;
}

/**
 * Months that go back to the pass when a season is closed on `endDate` (or deleted: `endDate`
 * null). A month is kept once MONTH_RETURN_DAYS of its days are used. `keptThrough` is the last day
 * of what the season still holds.
 */
export function monthsToReturn(
  season: SeasonLike,
  freeSeasonEndsOn: string | null | undefined,
  endDate: string | null,
  today: string
): { returned: number; keptThrough: string } {
  const free = startsInFreeWindow(season.startDate, freeSeasonEndsOn) ? 1 : 0;
  const taken = season.passMonths ?? 0;
  const usedThrough = endDate && endDate > today ? endDate : today;
  let kept = 0;
  while (kept < taken && usedThrough >= addDaysToDate(seasonMonthStart(season.startDate, free + kept + 1), MONTH_RETURN_DAYS)) {
    kept += 1;
  }
  const held = free + kept;
  return {
    returned: taken - kept,
    keptThrough: held > 0 ? seasonMonthEnd(season.startDate, held) : addDaysToDate(season.startDate, -1),
  };
}

export type GoalCreateDecision = { allowed: true } | { allowed: false; reason: PassGateReason };

/**
 * A new goal: a season open today or still to come, or a pass. Before any season the answer is
 * `season_first` (ADR-044): without it, an account that never starts a season could create goals
 * for free forever.
 */
export function decideGoalCreate(input: {
  status: OfferStatus;
  seasons: readonly SeasonLike[];
  today: string;
}): GoalCreateDecision {
  if (hasUsablePass(input.status)) return { allowed: true };
  const seasons = realSeasons(input.seasons);
  if (seasons.some((c) => c.endDate >= input.today)) return { allowed: true };
  return { allowed: false, reason: seasons.length === 0 ? 'season_first' : 'free_season_used' };
}

export function passRequiredMessageFa(kind: 'cycle' | 'goal' | 'month', reason?: PassGateReason): string {
  if (kind === 'goal') {
    return reason === 'season_first' ? PASS_REQUIRED_MESSAGES_FA.goalSeasonFirst : PASS_REQUIRED_MESSAGES_FA.goal;
  }
  return kind === 'month' ? PASS_REQUIRED_MESSAGES_FA.month : PASS_REQUIRED_MESSAGES_FA.cycle;
}

/* ------------------------------------------------------------------------------------------
 * Pass balance. Pure changes to the stored fields; the server applies them under the user's lock.
 * ---------------------------------------------------------------------------------------- */

export interface StoredPassFields {
  passPlanId: string | null;
  passMonthsLeft: number;
  passExpiresAt: string | null;
}

function stored(fields: PassFields): StoredPassFields {
  const t = fields.passExpiresAt ? new Date(fields.passExpiresAt).getTime() : NaN;
  return {
    passPlanId: fields.passPlanId ?? null,
    passMonthsLeft: passMonthsLeft(fields),
    passExpiresAt: Number.isFinite(t) ? new Date(t).toISOString() : null,
  };
}

/** A verified purchase (or an admin grant) adds season months. Prepaid, manual renewal. */
export function addPassMonths(fields: PassFields, planId: string, months: number): StoredPassFields {
  const next = stored(fields);
  return { ...next, passPlanId: planId, passMonthsLeft: next.passMonthsLeft + Math.max(1, Math.floor(months)) };
}

/** `months` were opened and the last of them ends on `endDate`. */
export function spendPassMonths(fields: PassFields, months: number, endDate: string): StoredPassFields {
  const next = stored(fields);
  if (months <= 0) return next;
  const end = endOfPassDay(endDate);
  return {
    ...next,
    passMonthsLeft: Math.max(0, next.passMonthsLeft - months),
    passExpiresAt: next.passExpiresAt && next.passExpiresAt > end ? next.passExpiresAt : end,
  };
}

/** `months` came back from a season that now holds nothing after `keptThrough`. */
export function returnPassMonths(fields: PassFields, months: number, keptThrough: string): StoredPassFields {
  const next = stored(fields);
  if (months <= 0) return next;
  const end = endOfPassDay(keptThrough);
  return {
    ...next,
    passMonthsLeft: next.passMonthsLeft + months,
    passExpiresAt: next.passExpiresAt && next.passExpiresAt < end ? next.passExpiresAt : end,
  };
}

/**
 * Copy the server-owned pass fields from a server user into the client profile. The client never
 * invents or edits them; this is the one place a response's pass fields are read.
 */
export function passFieldsFromServer(user: Record<string, unknown> | null | undefined): StoredPassFields & {
  freeSeasonEndsOn: string | null;
} {
  const str = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v : null);
  return {
    passPlanId: str(user?.passPlanId),
    passMonthsLeft: passMonthsLeft({ passMonthsLeft: user?.passMonthsLeft as number | null | undefined }),
    passExpiresAt: str(user?.passExpiresAt),
    freeSeasonEndsOn: str(user?.freeSeasonEndsOn),
  };
}
