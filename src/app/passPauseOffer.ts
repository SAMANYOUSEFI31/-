import type { Cycle, UserProfile } from '../../shared/types';
import { decidePause, pauseSeasonFacts, resolveOfferStatus } from '../../shared/offer/entitlement';

/**
 * What the pause bridge next to «شروع فصل» says (ADR-042 §5). No rule of its own: the same decision
 * as the «گذرنامهٔ فصل» panel and the server. It lives in src/app because the Product core never
 * reads pass fields (core-never-gated.test.ts); the Battlefield only gets the finished content.
 */
export type PassPauseOffer = 'none' | 'available' | 'paused';

export function passPauseOffer(
  profile: UserProfile | null | undefined,
  cycles: Cycle[],
  logicalToday: string,
  now?: Date
): PassPauseOffer {
  if (!profile) return 'none';
  if (resolveOfferStatus(profile, now).pass === 'paused') return 'paused';
  return decidePause(profile, pauseSeasonFacts(cycles, logicalToday), now).allowed ? 'available' : 'none';
}
