import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastItem, ToastType } from '../shared/components/feedback/Toast';
import { resolveToastDuration, remainingAfterPause } from '../shared/components/feedback/toastTiming';

export type ShowAppToast = (
  message: string,
  type?: ToastType,
  duration?: number,
  action?: { label: string; onClick: () => void }
) => void;

/** One toast at a time; its timer pauses on hover, focus, touch and a hidden tab (core-rules §4). */
export function useAppToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastRemainingRef = useRef(0);
  const toastStartedAtRef = useRef(0);
  const toastActiveIdRef = useRef<string | null>(null);

  const scheduleToastExpiry = useCallback((id: string, ms: number) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastActiveIdRef.current = id;
    toastRemainingRef.current = ms;
    toastStartedAtRef.current = Date.now();
    toastTimeoutRef.current = setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
      toastTimeoutRef.current = null;
      toastActiveIdRef.current = null;
    }, ms);
  }, []);

  const showAppToast = useCallback<ShowAppToast>((msg, type = 'success', duration, action) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const ms = resolveToastDuration(duration, Boolean(action));
    setToasts([{ id, message: msg, type, duration: ms, action }]);
    scheduleToastExpiry(id, ms);
  }, [scheduleToastExpiry]);

  const pauseToast = useCallback(() => {
    if (!toastTimeoutRef.current || !toastActiveIdRef.current) return;
    clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = null;
    toastRemainingRef.current = remainingAfterPause(
      toastRemainingRef.current,
      toastStartedAtRef.current,
      Date.now()
    );
  }, []);

  const resumeToast = useCallback(() => {
    const id = toastActiveIdRef.current;
    if (!id || toastTimeoutRef.current) return;
    scheduleToastExpiry(id, Math.max(toastRemainingRef.current, 1000));
  }, [scheduleToastExpiry]);

  const dismissToast = useCallback((id: string) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    toastActiveIdRef.current = null;
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  useEffect(() => () => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
  }, []);

  return { toasts, showAppToast, pauseToast, resumeToast, dismissToast };
}
