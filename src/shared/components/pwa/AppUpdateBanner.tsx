import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RefreshCw } from 'lucide-react';
import {
  applyWaitingUpdate,
  subscribeSwUpdate,
  type SwUpdateState
} from '../../pwa/swUpdateManager';

/**
 * In-app prompt when a waiting service worker / deferred reload is ready.
 * Hard-blocks only for in-flight mutations and focused form fields.
 * Durable offline-queue rows in localStorage are advisory — Apply stays enabled.
 */
export const AppUpdateBanner: React.FC = () => {
  const [state, setState] = useState<SwUpdateState>({
    updateReady: false,
    applying: false,
    buildId: '',
    blockedReason: null,
    pendingQueue: false,
    diagnosticLine: '',
    forced: false
  });

  useEffect(() => subscribeSwUpdate(setState), []);

  const handleUpdate = useCallback(async () => {
    const ok = await applyWaitingUpdate({ force: false });
    if (!ok) {
      setState((prev) => ({ ...prev }));
    }
  }, []);

  const blockedCopy =
    state.blockedReason === 'in-flight'
      ? 'یک ثبت در حال ارسال است. چند لحظه صبر کن.'
      : state.blockedReason === 'form-input'
        ? 'اول ورودی باز را تمام یا خارج شو؛ بعد به‌روزرسانی را بزن.'
        : null;

  const queueAdvisoryCopy = state.pendingQueue
    ? 'صف آفلاین روی همین دستگاه ذخیره است و بعد از به‌روزرسانی همگام می‌شود؛ می‌توانی الآن اعمال کنی.'
    : null;

  const isBlocked = Boolean(state.blockedReason);
  const isReady = !isBlocked;
  const shouldShow = state.updateReady && !state.applying;

  const title = state.forced ? 'به‌روزرسانی الزامی است' : 'نسخهٔ جدید آماده است';
  const body =
    blockedCopy ??
    queueAdvisoryCopy ??
    (state.forced
      ? 'برای ادامه، نسخهٔ تازه را اعمال کن. داده‌های دستگاه حفظ می‌شوند.'
      : 'به‌زودی به‌صورت امن اعمال می‌شود؛ یا الآن به‌روزرسانی را بزن.');

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.aside
          id="app-update-banner"
          role="status"
          aria-live="polite"
          aria-label="نسخه جدید بوشیدو"
          data-update-ready={isReady ? 'true' : 'false'}
          data-update-forced={state.forced ? 'true' : 'false'}
          data-update-pending-queue={state.pendingQueue ? 'true' : 'false'}
          data-update-diagnostic={state.diagnosticLine || undefined}
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className={`fixed bottom-20 sm:bottom-24 md:bottom-6 inset-inline-3 sm:inset-inline-start-6 sm:inset-inline-end-auto sm:max-w-md z-50 surface-z1 radius-card p-3.5 sm:p-4 shadow-xl shadow-black/60 pointer-events-auto select-none ${
            isReady
              ? 'border border-amber shadow-subtle'
              : 'border-standard'
          }`}
          dir="rtl"
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 shrink-0 radius-component border-standard flex items-center justify-center ${
                isReady ? 'bg-amber-subtle text-amber border-amber-subtle' : 'surface-z2 text-role-secondary'
              }`}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </div>

            <div className="flex-1 min-w-0">
              <h4
                className={`text-xs sm:text-sm font-bold leading-tight ${
                  isReady ? 'text-amber' : 'text-role-primary'
                }`}
              >
                {title}
              </h4>
              <p className="text-[11px] sm:text-xs text-role-secondary leading-relaxed mt-1 text-right">
                {body}
              </p>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={handleUpdate}
                  disabled={isBlocked}
                  aria-disabled={isBlocked}
                  aria-describedby={
                    isBlocked
                      ? 'app-update-blocked-reason'
                      : state.pendingQueue
                        ? 'app-update-queue-advisory'
                        : undefined
                  }
                  data-testid="app-update-apply"
                  className={`font-bold text-xs min-h-[44px] min-w-[44px] px-3.5 py-2 whitespace-nowrap inline-flex items-center justify-center gap-1.5 focus-ring-tactical touch-manipulation ${
                    isBlocked
                      ? 'btn-contract-primary opacity-50 cursor-not-allowed'
                      : 'btn-contract-primary bg-amber text-canvas-root border-amber shadow-subtle cursor-pointer active:scale-[0.98]'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{isReady ? 'اعمال نسخه' : 'به‌روزرسانی'}</span>
                </button>
                {isBlocked && (
                  <span
                    id="app-update-blocked-reason"
                    className="text-[11px] text-role-secondary leading-relaxed text-right"
                  >
                    {blockedCopy}
                  </span>
                )}
                {!isBlocked && state.pendingQueue && (
                  <span
                    id="app-update-queue-advisory"
                    className="text-[11px] text-role-secondary leading-relaxed text-right"
                  >
                    دادهٔ صف روی دستگاه می‌ماند
                  </span>
                )}
              </div>

              {state.diagnosticLine ? (
                <p
                  id="app-update-diagnostic"
                  data-testid="app-update-diagnostic"
                  className="mt-2 text-[10px] font-mono text-role-secondary/70 leading-relaxed break-all"
                  dir="ltr"
                  title={state.diagnosticLine}
                >
                  {state.diagnosticLine}
                </p>
              ) : null}
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
