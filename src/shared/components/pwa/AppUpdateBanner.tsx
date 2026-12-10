import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RefreshCw } from 'lucide-react';
import {
  applyWaitingUpdate,
  subscribeSwUpdate,
  type SwUpdateState
} from '../../pwa/swUpdateManager';

/**
 * Gentle in-app prompt when a waiting service worker is ready.
 * Does not auto-reload while offline queue / form input / in-flight sync is active.
 */
export const AppUpdateBanner: React.FC = () => {
  const [state, setState] = useState<SwUpdateState>({
    updateReady: false,
    applying: false,
    buildId: '',
    blockedReason: null
  });

  useEffect(() => subscribeSwUpdate(setState), []);

  const handleUpdate = useCallback(async () => {
    const ok = await applyWaitingUpdate({ force: false });
    if (!ok) {
      // Still blocked — keep banner; copy already explains why.
      setState((prev) => ({ ...prev }));
    }
  }, []);

  const blockedCopy =
    state.blockedReason === 'pending-queue'
      ? 'اول همگام‌سازی صف آفلاین تمام شود؛ بعد به‌روزرسانی را بزن.'
      : state.blockedReason === 'in-flight'
        ? 'یک ثبت در حال ارسال است. چند لحظه صبر کن.'
        : state.blockedReason === 'form-input'
          ? 'اول ورودی باز را تمام یا خارج شو؛ بعد به‌روزرسانی را بزن.'
          : null;

  const isBlocked = Boolean(state.blockedReason);
  const shouldShow = state.updateReady && !state.applying;

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.aside
          id="app-update-banner"
          role="status"
          aria-live="polite"
          aria-label="نسخه جدید بوشیدو"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-20 sm:bottom-24 md:bottom-6 inset-inline-3 sm:inset-inline-start-6 sm:inset-inline-end-auto sm:max-w-md z-50 surface-z1 border-standard radius-card p-3.5 sm:p-4 shadow-xl shadow-black/60 pointer-events-auto select-none"
          dir="rtl"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 shrink-0 radius-component surface-z2 border-standard flex items-center justify-center text-role-secondary">
              <RefreshCw className="w-4 h-4 text-role-secondary" aria-hidden="true" />
            </div>

            <div className="flex-1 min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-role-primary leading-tight">
                نسخهٔ جدید آماده است
              </h4>
              <p className="text-[11px] sm:text-xs text-role-secondary leading-relaxed mt-1 text-right">
                {blockedCopy ?? 'برای اعمال نسخهٔ تازه، به‌روزرسانی را بزن. داده‌های ذخیره‌شده روی دستگاه حفظ می‌شوند.'}
              </p>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={handleUpdate}
                  disabled={isBlocked}
                  aria-disabled={isBlocked}
                  aria-describedby={isBlocked ? 'app-update-blocked-reason' : undefined}
                  className="btn-contract-primary font-bold text-xs min-h-[44px] min-w-[44px] px-3.5 py-2 whitespace-nowrap inline-flex items-center justify-center gap-1.5 focus-ring-tactical shadow-subtle touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>به‌روزرسانی</span>
                </button>
                {isBlocked && (
                  <span
                    id="app-update-blocked-reason"
                    className="text-[11px] text-role-secondary leading-relaxed text-right"
                  >
                    {blockedCopy}
                  </span>
                )}
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
