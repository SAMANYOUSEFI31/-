import React, { useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { CheckCircle2, AlertTriangle, AlertOctagon, Info, X } from 'lucide-react';
import {
  MOTION_DURATION,
  MOTION_DISTANCE,
  enterTransition,
} from '../../motion/presets';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type?: ToastType;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface ToastProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  /** Pause the expiry timer (hover / focus / touch / hidden tab). */
  onPause?: () => void;
  onResume?: () => void;
}

const TYPE_ROLE: Record<ToastType, string> = {
  error: 'alert',
  warning: 'status',
  info: 'status',
  success: 'status',
};

/**
 * Stacked toasts with restrained enter/exit (no spring).
 * Duration / queue ownership stays with the caller (App) for this PR.
 */
export const Toast: React.FC<ToastProps> = ({ toasts, onDismiss, onPause, onResume }) => {
  const shouldReduceMotion = useReducedMotion();
  const reduced = Boolean(shouldReduceMotion);

  useEffect(() => {
    if (typeof document === 'undefined' || toasts.length === 0) return;
    const onVisibility = () => (document.hidden ? onPause?.() : onResume?.());
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [toasts.length, onPause, onResume]);

  return (
    <div
      className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none w-full max-w-sm px-4 select-none"
      dir="rtl"
    >
      <AnimatePresence mode="sync">
        {toasts.map((toast) => {
          const type = toast.type || 'success';

          return (
            <motion.div
              key={toast.id}
              layout={!reduced}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: MOTION_DISTANCE.md }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: MOTION_DISTANCE.sm }}
              transition={
                reduced
                  ? enterTransition(MOTION_DURATION.instant, true)
                  : {
                      duration: MOTION_DURATION.normal,
                      ease: [0.16, 1, 0.3, 1],
                    }
              }
              role={TYPE_ROLE[type]}
              aria-live={type === 'error' ? 'assertive' : 'polite'}
              onPointerEnter={onPause}
              onPointerLeave={onResume}
              onFocus={onPause}
              onBlur={onResume}
              onTouchStart={onPause}
              onTouchEnd={onResume}
              className={`pointer-events-auto w-full p-3.5 radius-card border backdrop-blur-xl shadow-subtle flex items-center justify-between gap-3 text-xs sm:text-sm font-bold ${
                type === 'error'
                  ? 'bg-alert-subtle border-alert-subtle text-role-primary'
                  : type === 'warning'
                  ? 'bg-amber-subtle border-amber-subtle text-role-primary'
                  : type === 'info'
                  ? 'bg-blue-subtle border-blue-subtle text-role-primary'
                  : 'surface-z1 border-emerald-subtle text-role-primary'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {type === 'error' && (
                  <div className="w-7 h-7 radius-component bg-alert-subtle border border-alert-subtle flex items-center justify-center shrink-0 text-alert">
                    <AlertOctagon className="w-4 h-4" />
                  </div>
                )}
                {type === 'warning' && (
                  <div className="w-7 h-7 radius-component bg-amber-subtle border border-amber-subtle flex items-center justify-center shrink-0 text-amber">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                )}
                {type === 'info' && (
                  <div className="w-7 h-7 radius-component bg-blue-subtle border border-blue-subtle flex items-center justify-center shrink-0 text-blue">
                    <Info className="w-4 h-4" />
                  </div>
                )}
                {type === 'success' && (
                  <div className="w-7 h-7 radius-component bg-emerald-subtle border border-emerald-subtle flex items-center justify-center shrink-0 text-emerald">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                )}

                <span className="leading-snug break-words text-role-primary">
                  {toast.message}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {toast.action && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.action?.onClick();
                      onDismiss(toast.id);
                    }}
                    className="btn-contract-mastery px-2.5 py-1 text-xs font-black shrink-0 whitespace-nowrap focus-ring-tactical"
                  >
                    {toast.action.label}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] radius-control surface-z2 hover:surface-z3 text-role-secondary hover:text-role-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer touch-manipulation focus-ring-tactical"
                  title="بستن اعلان"
                  aria-label="بستن اعلان"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
