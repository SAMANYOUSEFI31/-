import { useEffect } from 'react';
import {
  isEditableKeyboardTarget,
  resolveAltDigitTabShortcut,
} from '../layout/appKeyboardShortcuts';

export interface UseAppKeyboardShortcutsOptions {
  onNavigate: (tab: string) => void;
  /** When false, no global listener (e.g. modal open). Default true. */
  enabled?: boolean;
  /** Alt+0 only when the signed-in user may open Admin. */
  allowAdmin?: boolean;
}

/** Global Alt+digit navigation for Adaptive Shell expanded/desktop chrome. */
export function useAppKeyboardShortcuts({
  onNavigate,
  enabled = true,
  allowAdmin = false,
}: UseAppKeyboardShortcutsOptions): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableKeyboardTarget(event.target)) return;
      const tab = resolveAltDigitTabShortcut(event, { allowAdmin });
      if (!tab) return;
      event.preventDefault();
      onNavigate(tab);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, allowAdmin, onNavigate]);
}
