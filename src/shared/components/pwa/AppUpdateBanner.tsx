import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RefreshCw } from 'lucide-react';
import {
  applyUpdateNow,
  dismissUpdateNotice,
  subscribeSwUpdate,
  type SwUpdateState
} from '../../pwa/swUpdateManager';

/**
 * Fallback notice only (ADR-028). Updates normally apply silently while the app
 * is in the background; this appears only when the app has stayed open and in
 * front for a long time, and only at a safe moment (no open form or modal).
 * Neutral styling: amber is reserved for mastery / VIP.
 */
export const AppUpdateBanner: React.FC = () => {
  const [state, setState] = useState<SwUpdateState>({ noticeVisible: false, applying: false });

  useEffect(() => subscribeSwUpdate(setState), []);

  const handleApply = useCallback(() => {
    applyUpdateNow();
  }, []);

  const shouldShow = state.noticeVisible && !state.applying;

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.aside
          id="app-update-banner"
          role="status"
          aria-live="polite"
          aria-label="نسخهٔ تازهٔ بوشیدو"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-20 sm:bottom-24 md:bottom-6 inset-inline-3 sm:inset-inline-start-6 sm:inset-inline-end-auto sm:max-w-md z-50 surface-z1 border-standard radius-card p-3.5 sm:p-4 shadow-xl shadow-black/60 pointer-events-auto select-none"
          dir="rtl"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 shrink-0 radius-component surface-z2 border-standard flex items-center justify-center text-role-secondary">
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </div>

            <div className="flex-1 min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-role-primary leading-tight">
                نسخهٔ تازه آماده است
              </h4>
              <p className="text-[11px] sm:text-xs text-role-secondary leading-relaxed mt-1 text-right">
                با بارگذاری دوباره اعمال می‌شود و ثبت‌هایت سر جایشان می‌مانند.
              </p>

              <div className="flex items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={handleApply}
                  data-testid="app-update-apply"
                  className="btn-contract-primary font-bold text-xs min-h-[44px] px-3.5 py-1.5 whitespace-nowrap inline-flex items-center justify-center gap-1.5 focus-ring-tactical shadow-subtle cursor-pointer active:scale-[0.98] touch-manipulation"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>بارگذاری دوباره</span>
                </button>
                <button
                  type="button"
                  onClick={dismissUpdateNotice}
                  data-testid="app-update-later"
                  className="btn-contract-ghost text-xs min-h-[44px] px-3 py-1.5 whitespace-nowrap inline-flex items-center justify-center focus-ring-tactical cursor-pointer touch-manipulation"
                >
                  بعداً
                </button>
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
