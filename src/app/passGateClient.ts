/**
 * Client side of the Cycle Pass gate (ADR-040). The same shared decisions as the server
 * (shared/offer/entitlement.ts), asked before an optimistic create so the user's input is never
 * built into a season or goal the server will refuse. The server stays the authority (402).
 * Lives in src/app on purpose: core feature folders never read pass fields.
 */
import type { Cycle, UserProfile } from '../../shared/types';
import {
  decideCycleCreate,
  decideGoalCreate,
  FREE_SEASON_DAYS,
  inclusiveDaySpan,
  defaultSeasonLengthDays,
  passGateToday,
  passRequiredMessageFa,
  resolveOfferStatus,
  type PassGateReason,
} from '../../shared/offer/entitlement';
import { isReservedSampleCycleId } from '../../shared/engine/sampleData';

/** null when the season may be created; else the sentence to show. */
export function cycleCreateRefusal(
  profile: UserProfile | null | undefined,
  range: { startDate: string; endDate: string },
  now: Date = new Date()
): string | null {
  if (!profile?.id) return null;
  const decision = decideCycleCreate({
    status: resolveOfferStatus(profile, now),
    freeSeasonEndsOn: profile.freeSeasonEndsOn,
    startDate: range.startDate,
    endDate: range.endDate,
  });
  return 'reason' in decision ? passRequiredMessageFa('cycle', decision.reason) : null;
}

/** Length the season form opens with (30 while the free first season is unused), else null. */
export function seasonFormDefaultLength(profile: UserProfile | null | undefined, now: Date = new Date()): 30 | null {
  if (!profile?.id) return null;
  return defaultSeasonLengthDays({ status: resolveOfferStatus(profile, now), freeSeasonEndsOn: profile.freeSeasonEndsOn });
}

export interface GoalRefusal {
  messageFa: string;
  reason: PassGateReason;
}

/**
 * Last day of the free season as this device knows it. The server sets it when the season is
 * created; a season just made here (or still in the offline queue) already opens its goals, so the
 * season form's own first goal never meets a refusal. The server stays the authority.
 */
function knownFreeSeasonEnd(profile: UserProfile, cycles: ReadonlyArray<Cycle>): string | null {
  if (profile.freeSeasonEndsOn) return profile.freeSeasonEndsOn;
  const ends = cycles
    .filter((c) => !isReservedSampleCycleId(c.id) && inclusiveDaySpan(c.startDate, c.endDate) <= FREE_SEASON_DAYS)
    .map((c) => c.endDate)
    .sort();
  return ends[ends.length - 1] ?? null;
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
    freeSeasonEndsOn: knownFreeSeasonEnd(profile, cycles),
    today: passGateToday(now.getTime()),
  });
  return 'reason' in decision
    ? { reason: decision.reason, messageFa: passRequiredMessageFa('goal', decision.reason) }
    : null;
}
