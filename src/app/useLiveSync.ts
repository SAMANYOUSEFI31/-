import { useEffect, useRef, type MutableRefObject } from 'react';
import type { Review } from '../../shared/types';
import { startLiveSync, getDataWritesInFlight } from '../sync/liveSync';
import type { VisibilityRefetchOutcome } from '../sync/visibilitySyncUtils';
import { readSessionToken } from '../shared/auth/sessionTokenStore';
import { isFeatureEnabled, type FeatureFlags } from '../../shared/config/featureFlags';
import { hydrateGoalsBundle, type GoalsBundleSetters } from './goalsLoadHelpers';

/**
 * ADR-031: refresh from the server when another tab (BroadcastChannel) or another device
 * (sync cursor) changed this user's data. Cycles and days go through the visibility pull
 * (reconcile keeps unsent taps); reviews and goals follow when no write is in flight.
 */
export function useLiveSync(options: {
  authToken: string | null;
  featureFlags: FeatureFlags;
  activeAccountRef: MutableRefObject<string | null>;
  authTokenRef: MutableRefObject<string | null>;
  remoteRefetchRef: MutableRefObject<(force?: boolean) => Promise<VisibilityRefetchOutcome>>;
  setReviews: (reviews: Review[]) => void;
  goalsSetters: GoalsBundleSetters;
  /** Re-reads the account: a pass bought or paused, a name or day cutoff changed elsewhere. */
  refreshProfile: () => void;
}): void {
  const { authToken, featureFlags, activeAccountRef, authTokenRef, remoteRefetchRef, setReviews, goalsSetters } = options;
  const featureFlagsRef = useRef(featureFlags);
  featureFlagsRef.current = featureFlags;
  const refreshProfileRef = useRef(options.refreshProfile);
  refreshProfileRef.current = options.refreshProfile;

  useEffect(() => {
    if (!authToken) return;
    const handle = startLiveSync({
      getOwnerId: () => activeAccountRef.current,
      getToken: () => authTokenRef.current || readSessionToken(),
      onRemoteChange: async () => {
        const outcome = await remoteRefetchRef.current(true);
        if (outcome.status !== 'FETCHED') return false;
        const token = authTokenRef.current || readSessionToken();
        if (!token || getDataWritesInFlight() > 0) return true;
        refreshProfileRef.current();
        try {
          const reviewsRes = await fetch('/api/reviews', { headers: { Authorization: `Bearer ${token}` } });
          if (reviewsRes.ok) {
            const data = await reviewsRes.json();
            const list = Array.isArray(data) ? data : data?.reviews;
            if (Array.isArray(list) && getDataWritesInFlight() === 0) setReviews(list);
          }
          if (isFeatureEnabled(featureFlagsRef.current, 'goals') && getDataWritesInFlight() === 0) {
            await hydrateGoalsBundle(token, goalsSetters, {
              markLoading: false,
              isCancelled: () => getDataWritesInFlight() > 0,
            });
          }
        } catch {
          /* best-effort: the next signal retries */
        }
        return true;
      },
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') void handle.pollNow();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      handle.stop();
    };
  }, [authToken, activeAccountRef, authTokenRef, remoteRefetchRef, setReviews, goalsSetters]);
}
