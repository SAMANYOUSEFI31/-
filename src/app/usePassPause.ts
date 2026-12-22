import { useState } from 'react';
import type { UserProfile } from '../../shared/types';

export interface PassPauseOptions {
  authToken?: string | null;
  /** Logical today (cutoff applied), sent so the server judges the same day. */
  logicalToday?: string;
  /** The server's updated user after a pause or resume. */
  onPassUpdated?: (user: UserProfile) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

/** Pause and resume of the season pass: one handler for «گذرنامهٔ فصل» and the bridge on the Battlefield. */
export function usePassPause({ authToken, logicalToday, onPassUpdated, onShowToast }: PassPauseOptions) {
  const [busy, setBusy] = useState(false);

  const callPass = async (path: '/api/pass/pause' | '/api/pass/resume', done: string) => {
    if (!authToken || busy) return;
    setBusy(true);
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(logicalToday ? { clientLogicalToday: logicalToday } : {}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.user) {
        onShowToast?.(body?.messageFa || 'تغییر انجام نشد؛ دوباره امتحان کن.', 'error');
        return;
      }
      onPassUpdated?.(body.user as UserProfile);
      onShowToast?.(done, 'success');
    } catch {
      onShowToast?.('اتصال برقرار نشد؛ دوباره امتحان کن.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    pausePass: () => callPass('/api/pass/pause', 'گذرنامه در مکث است.'),
    resumePass: () => callPass('/api/pass/resume', 'گذرنامه دوباره در جریان است.'),
  };
}
