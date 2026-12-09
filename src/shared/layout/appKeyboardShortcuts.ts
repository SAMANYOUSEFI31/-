/**
 * Canonical Alt+digit main-nav shortcuts (BA-24 PR5 / Adaptive Shell §4.3).
 * Alt+1 نبرد · Alt+2 داشبورد · Alt+3 پروفایل · Alt+4 بایگانی · Alt+0 ادمین
 */

export type AppShortcutTab =
  | 'battlefield'
  | 'dashboard'
  | 'profile'
  | 'archives'
  | 'admin';

const CODE_TO_TAB: Record<string, AppShortcutTab> = {
  Digit1: 'battlefield',
  Digit2: 'dashboard',
  Digit3: 'profile',
  Digit4: 'archives',
  Digit0: 'admin',
};

const KEY_TO_TAB: Record<string, AppShortcutTab> = {
  '1': 'battlefield',
  '2': 'dashboard',
  '3': 'profile',
  '4': 'archives',
  '0': 'admin',
};

/** True when the event target is (or sits inside) an editable field. */
export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as Partial<HTMLElement> & { tagName?: string };
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.closest === 'function') {
    return Boolean(el.closest('[contenteditable="true"]'));
  }
  return false;
}

export interface ResolveAltDigitTabOptions {
  allowAdmin?: boolean;
}

/**
 * Resolve Alt+digit → main tab. Ignores Ctrl/Meta combos.
 * Returns null when the chord is not a nav shortcut or admin is disallowed.
 */
export function resolveAltDigitTabShortcut(
  event: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'code' | 'key'>,
  options: ResolveAltDigitTabOptions = {}
): AppShortcutTab | null {
  if (!event.altKey || event.ctrlKey || event.metaKey) return null;

  const tab = CODE_TO_TAB[event.code] ?? KEY_TO_TAB[event.key] ?? null;
  if (!tab) return null;
  if (tab === 'admin' && !options.allowAdmin) return null;
  return tab;
}
