/**
 * Client side of the Cycle Pass gate (ADR-047). The same shared decisions as the server
 * (shared/offer/entitlement.ts), asked before an optimistic create so the user's input is never
 * built into a season or goal the server will refuse. The server stays the authority (402) and
 * writes the open range itself. Lives in src/app on purpose: core feature folders never read pass
 * fields; the season form only gets finished sentences.
 */
import type { Cycle, UserProfile } from '../../shared/types';
import {
  decideGoalCreate,
  decideSeasonContinue,
  decideSeasonStart,
  monthsToReturn,
  MONTH_REFUSAL_MESSAGES_FA,
  passGateToday,
  passMonthsLeft,
  passRequiredMessageFa,
  resolveOfferStatus,
  type PassGateReason,
} from '../../shared/offer/entitlement';
import { isSampleCycle } from '../../shared/engine/sampleData';
import { SEASON_MONTHS, seasonMonthEnd, seasonMonthNameFa, seasonMonthOf } from '../../shared/engine/seasonMonths';
import { formatPersianDate } from '../../shared/utils/dateUtils';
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
