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
  monthsHeld,
  passGateToday,
  passMonthsLeft,
  passRequiredMessageFa,
  resolveOfferStatus,
  seasonToOpenOnPurchase,
  type PassGateReason,
} from '../../shared/offer/entitlement';
import { isSampleCycle } from '../../shared/engine/sampleData';
import { hasSeasonMonths, SEASON_MONTHS, seasonMonthEnd, seasonMonthNameFa, seasonMonthRangeFa } from '../../shared/engine/seasonMonths';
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

/** What a season starting on `startDate` opens for this account, said before it is created. */
export function seasonOpening(
  profile: UserProfile | null | undefined,
  cycles: ReadonlyArray<Cycle>,
  startDate: string
): SeasonOpening {
  const real = cycles.filter((c) => !isSampleCycle(c));
  // A first season made here (perhaps still in the offline queue) has already started the window.
  const firstStart = real.map((c) => c.startDate).sort()[0];
  const fields = {
    ...(profile ?? {}),
    freeSeasonEndsOn: profile?.freeSeasonEndsOn ?? (firstStart ? seasonMonthEnd(firstStart, 1) : null),
  };
  const decision = decideSeasonStart({ fields, seasons: real, startDate });
  if ('reason' in decision) {
    return { allowed: false, endDate: seasonMonthEnd(startDate, 1), termsFa: passRequiredMessageFa('cycle', decision.reason) };
  }
  const { endDate, passMonths } = decision;
  const free = passMonths === 0 || endDate > seasonMonthEnd(startDate, passMonths);
  const partial = endDate < seasonMonthEnd(startDate, 1);
  return { allowed: true, endDate, passMonths, termsFa: openingTermsFa(free, passMonths, endDate, partial, passMonthsLeft(fields)) };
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
  const decision = decideSeasonContinue({ season, seasons: cycles, fields: profile, today: passGateToday() });
  const needsPass = 'reason' in decision;
  if (needsPass && decision.reason !== 'months_needed') return null;
  const month = monthsHeld(season, profile.freeSeasonEndsOn);
  return (
    `${seasonMonthNameFa(month)} ${formatPersianDate(season.endDate, { short: true })} تمام می‌شود. ` +
    `بعدش خودت انتخاب می‌کنی: ادامه یا بستن فصل. ${seasonMonthNameFa(month + 1)} ` +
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
  now: Date = new Date()
): PurchaseOutcome {
  const today = passGateToday(now.getTime());
  const seasons = cycles.filter((c) => !isSampleCycle(c));
  const freeSeasonEndsOn = profile?.freeSeasonEndsOn ?? null;
  const fields = { ...addPassMonths(profile ?? {}, plan.id, plan.seasonMonths), freeSeasonEndsOn };
  const opened = seasonToOpenOnPurchase(seasons, fields, today);

  if (opened) {
    const { season, endDate, passMonths } = opened;
    const first = monthsHeld(season, freeSeasonEndsOn) + 1;
    const left = passMonthsLeft(fields) - passMonths;
    const which = season.startDate > today ? 'فصل بعدی‌ات' : 'این فصل';
    const rest = left > 0 ? `، و ${toPersianDigits(left)} ماه برای ${left > SEASON_MONTHS ? 'فصل‌های' : 'فصل'} بعد` : '';
    const freeDays = freeSeasonEndsOn !== null && today <= freeSeasonEndsOn && season.startDate <= freeSeasonEndsOn;
    return {
      coversFa: `${seasonMonthRangeFa(first, first + passMonths - 1)} ${which}${rest}`,
      whenFa:
        `ماه‌های ${which} همان لحظه باز می‌شوند، تا ${formatPersianDate(endDate)}.` +
        (freeDays ? ' خرید زودتر چیزی از ماه رایگان کم نمی‌کند.' : ''),
    };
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
