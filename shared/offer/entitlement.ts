/**
 * Cycle Pass — the one place that decides what a paid pass grants (ADR-040, offer.md).
 *
 * Model: the first season (up to FREE_SEASON_DAYS) is free once per account. After it, creating
 * a new season (`POST /api/cycles`) or a new goal (`POST /api/goals`) needs an active or paused
 * Cycle Pass. Nothing else is ever gated: logging an open season, ticking existing goals,
 * reviews, history, sync, export and account deletion read nothing from this module
 * (tests/contracts/core-never-gated.test.ts). A pass also opens every guide lesson.
 *
 * Every function here is pure; the server gate (`server/offer/passGate.ts`), the guide routes
 * and every client screen call the same functions (One Base).
 */

import { civilDateInTimeZone, MAX_NIGHT_OWL_CUTOFF_HOUR } from '../utils/dateUtils';
import { isReservedSampleCycleId } from '../engine/sampleData';
import { isLiveSeasonRange } from '../engine/cycleDayRange';

/** Length cap of the free first season. A longer first season needs a pass. */
export const FREE_SEASON_DAYS = 30;

/** A pass can be paused once per gap between two seasons, for at most this many days. */
export const PASS_PAUSE_MAX_DAYS = 30;

/**
 * After a pass ends, every lesson stays readable for this many days (soft landing); marking
 * lessons read closes. Working default inside the 14–30 day band (offer.md §4).
 */
export const GUIDE_LANDING_DAYS = 14;

/** The pass panel starts its in-app renewal reminder at this many days left. */
export const RENEWAL_REMINDER_DAYS = 7;

/** HTTP 402 code for a create that needs a pass. */
export const PASS_REQUIRED = 'PASS_REQUIRED' as const;

export const PASS_REQUIRED_MESSAGES_FA = {
  cycle: 'فصل اول رایگان استفاده شده است؛ برای شروع فصل تازه گذرنامهٔ فصل لازم است. همهٔ سوابق و ثبت فصل باز همچنان در دسترس‌اند.',
  cycleLength: 'فصل اول رایگان حداکثر ۳۰ روز است؛ برای فصل ۹۰روزه گذرنامهٔ فصل لازم است.',
  goalSeasonFirst: 'هدف تازه کنار یک فصل ساخته می‌شود؛ فصل اول ۳۰روزه رایگان است و هدف‌های همان فصل هم رایگان‌اند.',
  goal: 'هدف تازه پس از فصل اول رایگان گذرنامهٔ فصل می‌خواهد. تیک اهداف فعلی، مرور و سوابق همچنان باز است.',
} as const;

const DAY_MS = 86_400_000;

/**
 * The day the goal gate judges by, on server and client alike: the earliest logical today anywhere
 * on Earth (westernmost zone, latest night-owl cutoff). No zone or cutoff can end the free window
 * early, and the client never refuses a goal the server would accept.
 */
export function passGateToday(nowMs: number = Date.now()): string {
  return civilDateInTimeZone(new Date(nowMs - MAX_NIGHT_OWL_CUTOFF_HOUR * 3_600_000), 'Etc/GMT+12');
}

/** Pass fields as stored on the user (server) and copied to the profile (client). */
export interface PassFields {
  passPlanId?: string | null;
  /** End of the pass, not counting the pause that is open now. */
  passExpiresAt?: string | Date | null;
  /** Start of the open pause; null when the pass runs. */
  passPausedAt?: string | Date | null;
  /** Start of the latest pause, open or not (one pause per gap between seasons). */
  passLastPauseAt?: string | Date | null;
  /** Last day (YYYY-MM-DD) of the free first season; null while it is unused. */
  freeSeasonEndsOn?: string | null;
}

/** none = never had a pass; ended = had one, it is over. */
export type PassState = 'none' | 'active' | 'paused' | 'ended';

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
  /** Effective end of the pass (pause included); null when there never was one. */
  endsAt: string | null;
  /** Whole days left (rounded up) while active or paused; frozen during a pause. */
  daysLeft: number | null;
  /** Active (not paused) with RENEWAL_REMINDER_DAYS or fewer days left. */
  endingSoon: boolean;
  /** While paused: the moment the pause ends by itself. */
  pauseEndsAt: string | null;
  guide: GuideAccess;
  /** Last moment of the soft landing (only while `guide === 'landing'`). */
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

/** Time the open pause has credited so far (0 without a pause), capped at PASS_PAUSE_MAX_DAYS. */
function pauseCreditMs(fields: PassFields, nowMs: number): number {
  const pausedAt = toTime(fields.passPausedAt);
  if (pausedAt === null) return 0;
  const until = Math.min(nowMs, pausedAt + PASS_PAUSE_MAX_DAYS * DAY_MS);
  return Math.max(0, until - pausedAt);
}

function isPausedNow(fields: PassFields, nowMs: number): boolean {
  const pausedAt = toTime(fields.passPausedAt);
  return pausedAt !== null && nowMs < pausedAt + PASS_PAUSE_MAX_DAYS * DAY_MS;
}

/** Effective pass end in ms: the stored end plus whatever the open pause has credited. */
export function effectivePassEndMs(fields: PassFields, nowMs: number = Date.now()): number | null {
  const base = toTime(fields.passExpiresAt);
  if (base === null) return null;
  return base + pauseCreditMs(fields, nowMs);
}

export function resolveOfferStatus(fields: PassFields, now: Date = new Date()): OfferStatus {
  const nowMs = now.getTime();
  const end = effectivePassEndMs(fields, nowMs);
  const planId = fields.passPlanId ?? null;

  if (end === null) {
    return {
      pass: 'none', planId: null, endsAt: null, daysLeft: null, endingSoon: false,
      pauseEndsAt: null, guide: 'preview', landingEndsAt: null, landingDaysLeft: null,
    };
  }

  const endsAt = new Date(end).toISOString();
  if (isPausedNow(fields, nowMs)) {
    const pausedAt = toTime(fields.passPausedAt)!;
    const base = toTime(fields.passExpiresAt)!;
    return {
      pass: 'paused', planId, endsAt,
      daysLeft: daysUntil(base, pausedAt),
      endingSoon: false,
      pauseEndsAt: new Date(pausedAt + PASS_PAUSE_MAX_DAYS * DAY_MS).toISOString(),
      guide: 'full', landingEndsAt: null, landingDaysLeft: null,
    };
  }

  if (end > nowMs) {
    const left = daysUntil(end, nowMs);
    return {
      pass: 'active', planId, endsAt, daysLeft: left, endingSoon: left <= RENEWAL_REMINDER_DAYS,
      pauseEndsAt: null, guide: 'full', landingEndsAt: null, landingDaysLeft: null,
    };
  }

  const landingEnd = end + GUIDE_LANDING_DAYS * DAY_MS;
  const inLanding = landingEnd > nowMs;
  return {
    pass: 'ended', planId, endsAt, daysLeft: null, endingSoon: false, pauseEndsAt: null,
    guide: inLanding ? 'landing' : 'preview',
    landingEndsAt: inLanding ? new Date(landingEnd).toISOString() : null,
    landingDaysLeft: inLanding ? daysUntil(landingEnd, nowMs) : null,
  };
}

/** Active or paused: the pass is the user's and opens season and goal creation. */
export function hasUsablePass(status: OfferStatus): boolean {
  return status.pass === 'active' || status.pass === 'paused';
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
 * Gate decisions (402 PASS_REQUIRED). Only season creation and goal creation ask these.
 * ---------------------------------------------------------------------------------------- */

/** `season_first`: no season yet and no pass; the free first season opens goals, not a purchase. */
export type PassGateReason = 'free_season_used' | 'free_season_length' | 'season_first';

export type CycleCreateDecision =
  | { allowed: true; consumesFreeSeason: boolean }
  | { allowed: false; reason: PassGateReason };

export type GoalCreateDecision = { allowed: true } | { allowed: false; reason: PassGateReason };

/** Inclusive day count between two YYYY-MM-DD dates (UTC arithmetic, no time zone). */
export function inclusiveDaySpan(startDate: string, endDate: string): number {
  const s = Date.parse(`${startDate}T00:00:00Z`);
  const e = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return Number.POSITIVE_INFINITY;
  return Math.round((e - s) / DAY_MS) + 1;
}

/**
 * A new season: free once (the first season created without a pass, up to FREE_SEASON_DAYS);
 * otherwise a usable pass. A season created with a pass does not use the free season.
 */
export function decideCycleCreate(input: {
  status: OfferStatus;
  freeSeasonEndsOn: string | null | undefined;
  startDate: string;
  endDate: string;
}): CycleCreateDecision {
  if (hasUsablePass(input.status)) return { allowed: true, consumesFreeSeason: false };
  if (input.freeSeasonEndsOn) return { allowed: false, reason: 'free_season_used' };
  if (inclusiveDaySpan(input.startDate, input.endDate) > FREE_SEASON_DAYS) {
    return { allowed: false, reason: 'free_season_length' };
  }
  return { allowed: true, consumesFreeSeason: true };
}

/**
 * A new goal: a usable pass, or the free season from its creation until its last day. Before the
 * free season is started the answer is `season_first` (ADR-044): without it, an account that never
 * starts a season could create goals for free forever.
 * `today` is the logical day the request is judged at (YYYY-MM-DD).
 */
export function decideGoalCreate(input: {
  status: OfferStatus;
  freeSeasonEndsOn: string | null | undefined;
  today: string;
}): GoalCreateDecision {
  if (hasUsablePass(input.status)) return { allowed: true };
  if (!input.freeSeasonEndsOn) return { allowed: false, reason: 'season_first' };
  return input.today <= input.freeSeasonEndsOn ? { allowed: true } : { allowed: false, reason: 'free_season_used' };
}

/**
 * The season length the create form opens with: the free first season's length while it is still
 * unused and no pass is usable (so the plain «start» never meets a 402), else null (form default).
 */
export function defaultSeasonLengthDays(input: {
  status: OfferStatus;
  freeSeasonEndsOn: string | null | undefined;
}): typeof FREE_SEASON_DAYS | null {
  if (hasUsablePass(input.status) || input.freeSeasonEndsOn) return null;
  return FREE_SEASON_DAYS;
}

export function passRequiredMessageFa(kind: 'cycle' | 'goal', reason?: PassGateReason): string {
  if (kind === 'goal') {
    return reason === 'season_first' ? PASS_REQUIRED_MESSAGES_FA.goalSeasonFirst : PASS_REQUIRED_MESSAGES_FA.goal;
  }
  return reason === 'free_season_length' ? PASS_REQUIRED_MESSAGES_FA.cycleLength : PASS_REQUIRED_MESSAGES_FA.cycle;
}

/* ------------------------------------------------------------------------------------------
 * Pause between seasons and purchase.
 * ---------------------------------------------------------------------------------------- */

export type PauseRefusal = 'not_active' | 'season_open' | 'no_season_yet' | 'paused_this_gap';

export interface SeasonFacts {
  /** A live season (not archived) whose last day is today or later (running or upcoming). */
  hasOpenOrUpcomingSeason: boolean;
  /** createdAt of the newest real season, or null when the user never had one. */
  newestSeasonCreatedAt: string | Date | null;
}

export const PAUSE_REFUSAL_MESSAGES_FA: Record<PauseRefusal, string> = {
  not_active: 'مکث فقط برای گذرنامهٔ فعال است.',
  season_open: 'مکث فقط بین دو فصل ممکن است؛ فصل فعلی یا فصل برنامه‌ریزی‌شده هنوز باز است.',
  no_season_yet: 'مکث برای فاصلهٔ بین دو فصل است؛ هنوز فصلی تمام نشده است.',
  paused_this_gap: 'در این فاصلهٔ بین دو فصل یک بار مکث کرده‌ای.',
};

/**
 * Season facts for the pause rule from the user's seasons (one base for the server route and the
 * «گذرنامهٔ فصل» panel). The read-only sample never opens or closes a gap; a season owns its days
 * while live (isLiveSeasonRange) and is open while its last day is `today` or later.
 */
export function pauseSeasonFacts(
  cycles: ReadonlyArray<{ id: string; endDate: string; isArchived?: boolean | null; endedEarlyAt?: unknown; createdAt?: unknown }>,
  today: string
): SeasonFacts {
  const real = cycles.filter((c) => !isReservedSampleCycleId(c.id));
  const created = real.map((c) => new Date(c.createdAt as string | Date).getTime()).filter(Number.isFinite);
  return {
    hasOpenOrUpcomingSeason: real.filter(isLiveSeasonRange).some((c) => c.endDate >= today),
    newestSeasonCreatedAt: created.length ? new Date(Math.max(...created)) : null,
  };
}

export function decidePause(
  fields: PassFields,
  seasons: SeasonFacts,
  now: Date = new Date()
): { allowed: true } | { allowed: false; reason: PauseRefusal } {
  const status = resolveOfferStatus(fields, now);
  if (status.pass !== 'active') return { allowed: false, reason: 'not_active' };
  if (seasons.hasOpenOrUpcomingSeason) return { allowed: false, reason: 'season_open' };
  const newest = toTime(seasons.newestSeasonCreatedAt);
  if (newest === null) return { allowed: false, reason: 'no_season_yet' };
  const lastPause = toTime(fields.passLastPauseAt);
  if (lastPause !== null && lastPause >= newest) return { allowed: false, reason: 'paused_this_gap' };
  return { allowed: true };
}

export interface StoredPassFields {
  passPlanId: string | null;
  passExpiresAt: string | null;
  passPausedAt: string | null;
  passLastPauseAt: string | null;
}

function stored(fields: PassFields): StoredPassFields {
  const iso = (v: string | Date | null | undefined) => {
    const t = toTime(v);
    return t === null ? null : new Date(t).toISOString();
  };
  return {
    passPlanId: fields.passPlanId ?? null,
    passExpiresAt: iso(fields.passExpiresAt),
    passPausedAt: iso(fields.passPausedAt),
    passLastPauseAt: iso(fields.passLastPauseAt),
  };
}

/** Close the open pause (if any): its credit moves into the stored end. */
export function applyResume(fields: PassFields, now: Date = new Date()): StoredPassFields {
  const next = stored(fields);
  const base = toTime(fields.passExpiresAt);
  if (base === null || toTime(fields.passPausedAt) === null) return { ...next, passPausedAt: null };
  return {
    ...next,
    passExpiresAt: new Date(base + pauseCreditMs(fields, now.getTime())).toISOString(),
    passPausedAt: null,
  };
}

/** Start a pause now. Callers check `decidePause` first. */
export function applyPause(fields: PassFields, now: Date = new Date()): StoredPassFields {
  const nowIso = now.toISOString();
  return { ...applyResume(fields, now), passPausedAt: nowIso, passLastPauseAt: nowIso };
}

/**
 * A verified purchase adds `durationDays` exactly once. A running or paused pass extends from
 * its stored end (an open pause keeps running); an ended pass starts now. Prepaid, manual renewal.
 */
export function applyPassPurchase(
  fields: PassFields,
  planId: string,
  durationDays: number,
  now: Date = new Date()
): StoredPassFields {
  const nowMs = now.getTime();
  const durationMs = Math.max(1, Math.floor(durationDays)) * DAY_MS;
  if (isPausedNow(fields, nowMs)) {
    const next = stored(fields);
    const base = toTime(fields.passExpiresAt)!;
    return { ...next, passPlanId: planId, passExpiresAt: new Date(base + durationMs).toISOString() };
  }
  const folded = applyResume(fields, now);
  const base = toTime(folded.passExpiresAt);
  const from = base !== null && base > nowMs ? base : nowMs;
  return { ...folded, passPlanId: planId, passExpiresAt: new Date(from + durationMs).toISOString() };
}

/**
 * Copy the server-owned pass fields from a server user into the client profile. The client never
 * invents or edits them; this is the one place a response's pass fields are read.
 */
export function passFieldsFromServer(user: Record<string, unknown> | null | undefined): {
  passPlanId: string | null;
  passExpiresAt: string | null;
  passPausedAt: string | null;
  passLastPauseAt: string | null;
  freeSeasonEndsOn: string | null;
} {
  const str = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v : null);
  return {
    passPlanId: str(user?.passPlanId),
    passExpiresAt: str(user?.passExpiresAt),
    passPausedAt: str(user?.passPausedAt),
    passLastPauseAt: str(user?.passLastPauseAt),
    freeSeasonEndsOn: str(user?.freeSeasonEndsOn),
  };
}
