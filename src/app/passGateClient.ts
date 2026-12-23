/**
 * Client side of the Cycle Pass gate (ADR-047). The same shared decisions as the server
 * (shared/offer/entitlement.ts), asked before an optimistic create so the user's input is never
 * built into a season or goal the server will refuse. The server stays the authority (402) and
 * writes the open range itself. Lives in src/app on purpose: core feature folders never read pass
 * fields; the season form only gets finished sentences.
 */
import type { Cycle, SubscriptionPlan, UserProfile } from '../../shared/types';
import {
  addPassMonths,
  decideGoalCreate,
  decideSeasonContinue,
  decideSeasonStart,
  monthsToReturn,
  MONTH_REFUSAL_MESSAGES_FA,
  passGateToday,
  passMonthsLeft,
  passRequiredMessageFa,
  resolveOfferStatus,
  seasonToOpenOnPurchase,
  type PassGateReason,
} from '../../shared/offer/entitlement';
import { isSampleCycle } from '../../shared/engine/sampleData';
import { hasSeasonMonths, SEASON_MONTHS, seasonMonthEnd, seasonMonthNameFa, seasonMonthOf } from '../../shared/engine/seasonMonths';
import { daysBetween, formatPersianDate } from '../../shared/utils/dateUtils';
import { toPersianDigits } from '../../shared/utils/numberUtils';

export type SeasonOpening =
  | { allowed: true; endDate: string; passMonths: number; termsFa: string }
  | { allowed: false; endDate: string; termsFa: string };

/** Month names by how many are open: «ماه اول», «ماه اول و دوم», … */
const FROM_PASS_FA = ['', 'ماه اول', 'ماه اول و دوم', 'هر سه ماه'] as const;

function openingTermsFa(free: boolean, passMonths: number, endDate: string, partial: boolean, monthsLeft: number): string {
  if (free && passMonths === 0) {
    return partial
      ? `ماه رایگانت تا ${formatPersianDate(endDate)} است و این فصل تا همان روز باز می‌شود. ادامه‌اش با گذرنامهٔ فصل است.`
      : 'ماه اول رایگان است. ماه دوم و سوم با گذرنامهٔ فصل باز می‌شوند.';
  }
  const held = passMonths + (free ? 1 : 0);
  const opened = free
    ? `ماه اول رایگان است و گذرنامه‌ات ${passMonths === 1 ? 'ماه دوم' : 'ماه دوم و سوم'} را باز می‌کند.`
    : `گذرنامه‌ات ${FROM_PASS_FA[passMonths]} این فصل را باز می‌کند.`;
  if (held >= SEASON_MONTHS) return opened;
  // Months stay unopened for one of two reasons: the pass has no more, or another season is in the way.
  return monthsLeft > passMonths
    ? `${opened} بقیه جا ندارد، چون فصل دیگری در آن روزهاست.`
    : `${opened} بقیه‌اش گذرنامهٔ تازه می‌خواهد.`;
}

/** The account's pass fields; a first season made here (perhaps still queued) already started the window. */
function passFieldsOf(profile: UserProfile | null | undefined, real: readonly Cycle[]) {
  const firstStart = real.map((c) => c.startDate).sort()[0];
  return {
    ...(profile ?? {}),
    freeSeasonEndsOn: profile?.freeSeasonEndsOn ?? (firstStart ? seasonMonthEnd(firstStart, 1) : null),
  };
}

/** What a season starting on `startDate` opens for this account, said before it is created. */
export function seasonOpening(
  profile: UserProfile | null | undefined,
  cycles: ReadonlyArray<Cycle>,
  startDate: string
): SeasonOpening {
  const real = cycles.filter((c) => !isSampleCycle(c));
  const fields = passFieldsOf(profile, real);
  const decision = decideSeasonStart({ fields, seasons: real, startDate });
  if ('reason' in decision) {
    return { allowed: false, endDate: seasonMonthEnd(startDate, 1), termsFa: passRequiredMessageFa('cycle', decision.reason) };
  }
  const { endDate, passMonths } = decision;
  const free = passMonths === 0 || endDate > seasonMonthEnd(startDate, passMonths);
  const partial = endDate < seasonMonthEnd(startDate, 1);
  return { allowed: true, endDate, passMonths, termsFa: openingTermsFa(free, passMonths, endDate, partial, passMonthsLeft(fields)) };
}

/** «ماه دوم» or «ماه دوم و سوم»; a cut-short free month names its rest first. */
export function openedMonthsFa(cycle: Pick<Cycle, 'startDate' | 'endDate'>, newEnd: string): string {
  const from = seasonMonthOf(cycle.startDate, cycle.endDate);
  const to = seasonMonthOf(cycle.startDate, newEnd);
  const rest = cycle.endDate < seasonMonthEnd(cycle.startDate, from) ? `بقیهٔ ${seasonMonthNameFa(from)} و ` : '';
  const months = to > from + 1 ? `${seasonMonthNameFa(from + 1)} و ${seasonMonthNameFa(to).replace('ماه ', '')}` : seasonMonthNameFa(from + 1);
  return rest + months;
}

export interface SeasonGoOnTerms {
  /** The balance is empty: going on starts with a pass. */
  needsPass: boolean;
  textFa: string;
}

/** What «ادامهٔ فصل» opens for this account, said beside the button. The server decides (402/409). */
export function seasonGoOnTerms(
  profile: UserProfile | null | undefined,
  cycles: ReadonlyArray<Cycle>,
  season: Cycle,
  now: Date = new Date()
): SeasonGoOnTerms {
  const real = cycles.filter((c) => !isSampleCycle(c));
  const decision = decideSeasonContinue({
    season,
    seasons: real,
    fields: passFieldsOf(profile, real),
    today: passGateToday(now.getTime()),
  });
  if (!('reason' in decision)) {
    return {
      needsPass: false,
      textFa: `گذرنامه‌ات ${openedMonthsFa(season, decision.endDate)} را باز می‌کند، تا ${formatPersianDate(decision.endDate, { short: true })}.`,
    };
  }
  if (decision.reason !== 'months_needed') return { needsPass: false, textFa: MONTH_REFUSAL_MESSAGES_FA[decision.reason] };
  const rest = openedMonthsFa(season, seasonMonthEnd(season.startDate, SEASON_MONTHS));
  return { needsPass: true, textFa: `${rest} با گذرنامهٔ فصل باز می‌شود.` };
}

/** Months an early end gives back to the pass, as a sentence; null when none. */
export function monthsBackFa(profile: UserProfile | null | undefined, cycles: ReadonlyArray<Cycle>, season: Cycle, endDate: string): string | null {
  const { freeSeasonEndsOn } = passFieldsOf(profile, cycles.filter((c) => !isSampleCycle(c)));
  const { returned } = monthsToReturn(season, freeSeasonEndsOn, endDate, passGateToday());
  return returned > 0 ? `${toPersianDigits(returned)} ماه استفاده‌نشده به گذرنامه‌ات برمی‌گردد.` : null;
}

/** «مسیر» says when the open part ends from this many days before it (day 24 of 30, ADR-047 §2). */
const MONTH_END_NOTICE_DAYS = 6;

/**
 * One quiet line on «مسیر» in the last days of the open part, while the season can still go on. No
 * countdown and nothing about loss: the day, what comes after it, and whether a pass is needed.
 */
export function monthEndNoteFa(
  profile: UserProfile | null | undefined,
  cycles: ReadonlyArray<Cycle>,
  season: Cycle | null | undefined,
  logicalToday: string
): string | null {
  if (!profile || !season || isSampleCycle(season) || season.reportRead || !hasSeasonMonths(season)) return null;
  const daysLeft = daysBetween(logicalToday, season.endDate);
  if (logicalToday < season.startDate || daysLeft < 0 || daysLeft > MONTH_END_NOTICE_DAYS) return null;
  const real = cycles.filter((c) => !isSampleCycle(c));
  const decision = decideSeasonContinue({ season, seasons: real, fields: passFieldsOf(profile, real), today: passGateToday() });
  const needsPass = 'reason' in decision;
  if (needsPass && decision.reason !== 'months_needed') return null;
  const month = seasonMonthOf(season.startDate, season.endDate);
  const nextEnd = seasonMonthEnd(season.startDate, month + 1);
  // A free month cut short by its window does not end here; the open days do.
  const ending = season.endDate < seasonMonthEnd(season.startDate, month) ? 'بخش بازِ این فصل' : seasonMonthNameFa(month);
  return (
    `${ending} ${formatPersianDate(season.endDate, { short: true })} تمام می‌شود. ` +
    `بعدش خودت انتخاب می‌کنی: ادامه یا بستن فصل. ${openedMonthsFa(season, nextEnd)} ` +
    (needsPass ? 'با گذرنامهٔ فصل باز می‌شود.' : 'از گذرنامه‌ات باز می‌شود.')
  );
}

export interface PurchaseOutcome {
  /** What this pass covers for this account, or null when nothing opens at once. */
  coversFa: string | null;
  /** The same for every pass: when its months open. */
  whenFa: string;
}

/** What buying `plan` now does to this account's seasons: the server's own rule, asked beforehand. */
export function purchaseOutcome(
  profile: UserProfile | null | undefined,
  cycles: ReadonlyArray<Cycle>,
  plan: Pick<SubscriptionPlan, 'id' | 'seasonMonths'>,
  now: Date = new Date(),
  /** `logicalToday`: the user's own day. `goingOnId`: the season whose «ادامهٔ فصل» waits for this purchase. */
  device: { logicalToday?: string; goingOnId?: string | null } = {}
): PurchaseOutcome {
  const today = passGateToday(now.getTime());
  const seasons = cycles.filter((c) => !isSampleCycle(c));
  const { freeSeasonEndsOn } = passFieldsOf(profile, seasons);
  const fields = { ...addPassMonths(profile ?? {}, plan.id, plan.seasonMonths), freeSeasonEndsOn };
  const opened = seasonToOpenOnPurchase(seasons, fields, today) ?? goingOnNow();

  if (opened) {
    const { season, endDate, passMonths } = opened;
    const left = passMonthsLeft(fields) - passMonths;
    const which = season.startDate > today ? 'فصل بعدی‌ات' : 'این فصل';
    const rest = left > 0 ? `، و ${toPersianDigits(left)} ماه برای ${left > SEASON_MONTHS ? 'فصل‌های' : 'فصل'} بعد` : '';
    const freeDays = freeSeasonEndsOn !== null && (device.logicalToday ?? today) <= freeSeasonEndsOn && season.startDate <= freeSeasonEndsOn;
    return {
      coversFa: `${openedMonthsFa(season, endDate)} ${which}${rest}`,
      whenFa:
        `ماه‌های ${which} همان لحظه باز می‌شوند، تا ${formatPersianDate(endDate)}.` +
        (freeDays ? ' خرید زودتر چیزی از ماه رایگان کم نمی‌کند.' : ''),
    };
  }
  /** Past the days a purchase opens by itself, the app carries out the «ادامهٔ فصل» that was asked. */
  function goingOnNow() {
    const season = seasons.find((c) => c.id === device.goingOnId);
    const decision = season && decideSeasonContinue({ season, seasons, fields, today });
    return decision?.allowed ? { season: season!, endDate: decision.endDate, passMonths: decision.passMonths } : null;
  }

  const waiting = seasons.some(
    (season) => !season.reportRead && !season.isArchived && season.startDate <= today &&
      decideSeasonContinue({ season, seasons, fields, today }).allowed
  );
  if (waiting) return { coversFa: null, whenFa: 'پس از خرید خودت انتخاب می‌کنی: ادامهٔ همین فصل یا فصل تازه.' };
  return {
    coversFa: null,
    whenFa:
      seasons.length === 0 && freeSeasonEndsOn === null
        ? 'ماه اولِ فصل اول رایگان است و از گذرنامه کم نمی‌شود. ماه‌های گذرنامه پس از آن می‌آیند.'
        : 'ماه‌ها در گذرنامه می‌مانند و با شروع فصل بعدی باز می‌شوند.',
  };
}

export interface GoalRefusal {
  messageFa: string;
  reason: PassGateReason;
}

/** null when a goal may be created now; else why not (same day rule as the server). */
export function goalCreateRefusal(
  profile: UserProfile | null | undefined,
  cycles: ReadonlyArray<Cycle> = [],
  now: Date = new Date()
): GoalRefusal | null {
  if (!profile?.id) return null;
  const decision = decideGoalCreate({
    status: resolveOfferStatus(profile, now),
    seasons: cycles,
    today: passGateToday(now.getTime()),
  });
  return 'reason' in decision
    ? { reason: decision.reason, messageFa: passRequiredMessageFa('goal', decision.reason) }
    : null;
}

/** What «اهداف» offers in place of the goal form while a new goal would be refused. */
export interface GoalSeasonOffer {
  /** `pass` when a new season would be refused too. */
  action: 'season' | 'pass';
  reason: PassGateReason;
  messageFa: string;
}

/** null when a goal may be created; asked before the form opens, never after it is filled. */
export function goalSeasonOffer(
  profile: UserProfile | null | undefined,
  cycles: ReadonlyArray<Cycle>,
  logicalToday: string,
  now: Date = new Date()
): GoalSeasonOffer | null {
  const refusal = goalCreateRefusal(profile, cycles, now);
  if (!refusal) return null;
  const opening = seasonOpening(profile, cycles, logicalToday);
  if (!opening.allowed) {
    // Also when the only season was deleted: the free month is over, so it must not be promised.
    const reason = 'free_season_used' as const;
    return { action: 'pass', reason, messageFa: passRequiredMessageFa('goal', reason) };
  }
  return {
    action: 'season',
    reason: refusal.reason,
    // A restart inside the free month: the refusal's own sentence would ask for a pass.
    messageFa:
      refusal.reason === 'season_first'
        ? refusal.messageFa
        : `هدف تازه کنار یک فصل باز ساخته می‌شود. ${opening.termsFa}`,
  };
}
