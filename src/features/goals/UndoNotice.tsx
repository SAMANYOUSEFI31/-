import React, { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '../../design-system';
/** Reversible actions get Undo, not a confirm dialog (core rule). Visible ≥ 10 s. */
export const UNDO_WINDOW_MS = 10_000;

export interface UndoNoticeState {
  id: number;
  message: string;
  undo: () => void;
}

export function useUndoNotice() {
  const [notice, setNotice] = useState<UndoNoticeState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setNotice(null);
  }, []);

  const show = useCallback((message: string, undo: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    setNotice({ id: Date.now(), message, undo });
    timer.current = setTimeout(() => setNotice(null), UNDO_WINDOW_MS);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { notice, show, clear };
}

export const UndoNotice: React.FC<{ notice: UndoNoticeState | null; onDone: () => void }> = ({
  notice,
  onDone,
}) => {
  if (!notice) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      dir="rtl"
      data-testid="goal-undo-notice"
      className="fixed inset-x-3 bottom-40 md:bottom-24 layer-toast mx-auto max-w-md surface-z3 border-standard radius-container shadow-raised p-3 flex items-center justify-between gap-3"
    >
      <span className="text-xs text-role-primary leading-relaxed text-start">{notice.message}</span>
      <Button variant="secondary"
        type="button"
        onClick={() => {
          notice.undo();
          onDone();
        }}
        className="min-h-11 px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
      >
        بازگردانی
      </Button>
    </div>
  );
};
