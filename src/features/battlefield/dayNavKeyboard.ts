import { isEditableKeyboardTarget } from '../../shared/layout/appKeyboardShortcuts';

/**
 * RTL: ArrowLeft is the next day, ArrowRight is the previous day.
 * Returns +1 / -1, or null when the key is not a day-nav chord.
 */
export function resolveBattlefieldArrowDayDelta(
  event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'target'>,
  dir: 'rtl' | 'ltr' = 'rtl'
): number | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  if (isEditableKeyboardTarget(event.target)) return null;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return null;
  const goingLeft = event.key === 'ArrowLeft';
  if (dir === 'rtl') return goingLeft ? 1 : -1;
  return goingLeft ? -1 : 1;
}
