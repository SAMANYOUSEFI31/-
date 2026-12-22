import { useCallback, useRef, useState } from 'react';
import { countUnsentWrites, hasUnsentWrites, type UnsentWrites } from '../sync/unsentWrites';
import { flushPendingGuideProgress } from '../features/bootcamp/bootcampOfflineCache';

/** Longest wait for the last send before asking; a slow network must not trap the user. */
export const LOGOUT_SEND_TIMEOUT_MS = 6000;

/**
 * Logout wipes the account's data from this device (data-retention §1), so writes that never
 * reached the server would be lost with it. Order: nothing waiting → leave at once; otherwise
 * send them; if some still cannot be sent, ask once and name what is lost (core rule: user input
 * is never deleted silently). An expired session never comes here; it keeps the partition.
 */
export function useLogout(options: {
  getOwnerId: () => string | null;
  getToken: () => string | null;
  sendWaiting: (ownerId: string, token: string) => Promise<unknown>;
  leaveAccount: () => void;
}) {
  const { getOwnerId, getToken, sendWaiting, leaveAccount } = options;
  const [unsentAtLogout, setUnsentAtLogout] = useState<UnsentWrites | null>(null);
  const sendingRef = useRef(false);

  const handleLogout = useCallback(async () => {
    if (sendingRef.current) return;
    const ownerId = getOwnerId();
    if (!ownerId || !hasUnsentWrites(countUnsentWrites(ownerId))) {
      leaveAccount();
      return;
    }
    const token = getToken();
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (token && online && countUnsentWrites(ownerId).waiting > 0) {
      sendingRef.current = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          Promise.allSettled([sendWaiting(ownerId, token), flushPendingGuideProgress(token)]),
          new Promise((resolve) => {
            timer = setTimeout(resolve, LOGOUT_SEND_TIMEOUT_MS);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
        sendingRef.current = false;
      }
      // Another account took over while sending: this logout no longer has a subject.
      if (getOwnerId() !== ownerId) return;
    }
    const left = countUnsentWrites(ownerId);
    if (hasUnsentWrites(left)) setUnsentAtLogout(left);
    else leaveAccount();
  }, [getOwnerId, getToken, sendWaiting, leaveAccount]);

  const cancelLogout = useCallback(() => setUnsentAtLogout(null), []);
  const confirmLogout = useCallback(() => {
    setUnsentAtLogout(null);
    leaveAccount();
  }, [leaveAccount]);

  return { handleLogout, unsentAtLogout, cancelLogout, confirmLogout };
}
