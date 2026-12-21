/**
 * Client side of the Cycle Pass gate (ADR-040). The same shared decisions as the server
 * (shared/offer/entitlement.ts), asked before an optimistic create so the user's input is never
 * built into a season or goal the server will refuse. The server stays the authority (402).
 * Lives in src/app on purpose: core feature folders never read pass fields.
 */
import type { UserProfile } from '../../shared/types';
import {
  decideCycleCreate,
  decideGoalCreate,
  defaultSeasonLengthDays,
  passGateToday,
  passRequiredMessageFa,
  resolveOfferStatus,
} from '../../shared/offer/entitlement';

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

/** null when a goal may be created now; else the sentence to show (same day rule as the server). */
export function goalCreateRefusal(profile: UserProfile | null | undefined, now: Date = new Date()): string | null {
  if (!profile?.id) return null;
  const allowed = decideGoalCreate({
    status: resolveOfferStatus(profile, now),
    freeSeasonEndsOn: profile.freeSeasonEndsOn,
    today: passGateToday(now.getTime()),
  });
  return allowed ? null : passRequiredMessageFa('goal');
}
