import { isEditableKeyboardTarget } from '../../shared/layout/appKeyboardShortcuts';
import type { HabitKey } from '../../../shared/types';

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

const PILLAR_BY_CODE: Record<string, HabitKey> = {
  Digit1: 'wakeUp',
  Digit2: 'workout',
  Digit3: 'study',
  Digit4: 'journal',
  Numpad1: 'wakeUp',
  Numpad2: 'workout',
  Numpad3: 'study',
  Numpad4: 'journal',
};

/**
 * ADR-039 ت۴: plain 1–4 toggle the four pillars in screen order (Persian or Latin layout, by
 * physical key). Alt+digit stays the tab shortcut; nothing fires while typing in a field.
 */
export function resolvePillarShortcut(
  event: Pick<KeyboardEvent, 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'target'>
): HabitKey | null {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return null;
  if (isEditableKeyboardTarget(event.target)) return null;
  return PILLAR_BY_CODE[event.code] ?? null;
}
