import { useEffect, useRef, useCallback } from 'react';
import { isModalTopmost, pushModal, removeModal } from './modalStack';

/**
 * Standard CSS selector for focusable DOM elements
 */
export const FOCUSABLE_ELEMENTS_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'area[href]:not([tabindex="-1"])',
  'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'iframe:not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
  '[contentEditable=true]:not([tabindex="-1"])'
].join(', ');

/**
 * Checks if a DOM element is visible and capable of receiving focus
 */
export function isElementVisible(el: HTMLElement): boolean {
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (el.hasAttribute('disabled')) return false;
  if (el.getAttribute('tabindex') === '-1') return false;

  // Check inline style directly (works in Node and browser)
  if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) {
    return false;
  }

  // In standard browser environment, check computed style
  if (typeof window !== 'undefined' && 'getComputedStyle' in window) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }

  // If layout metrics exist, verify non-zero size or parent attachment
  if (el.offsetWidth === 0 && el.offsetHeight === 0 && el.getClientRects && el.getClientRects().length === 0) {
    // If element or parent has offsetParent null and not fixed/body, it may be hidden
    if (el.offsetParent === null && el.style && el.style.position !== 'fixed' && el.tagName !== 'BODY') {
      return false;
    }
  }

  return true;
}

/**
 * Retrieves all focusable, visible elements inside a container in DOM order
 */
export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const matches = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_ELEMENTS_SELECTOR));
  return matches.filter(isElementVisible);
}

/**
 * Evaluates whether Escape dismissal should be prevented (e.g. during an in-flight operation)
 */
export function shouldBlockEscape(isBusy?: boolean): boolean {
  return Boolean(isBusy);
}

/**
 * Evaluates whether backdrop click dismissal should be prevented (e.g. during an in-flight operation)
 */
export function shouldBlockBackdropDismiss(isBusy?: boolean): boolean {
  return Boolean(isBusy);
}

/**
 * Pure handler for backdrop click dismissal.
 * Enforces:
 * 1. Only triggers if the click target is the backdrop container itself (e.target === e.currentTarget)
 * 2. Does NOT trigger if isBusy / in-flight save is active
 * 3. Does NOT trigger if event default was already prevented
 * 4. Safe against accidental-close while scrolling (uses standard onClick)
 * Returns true if dismissed, false otherwise.
 */
export function handleBackdropClick(
  e: { target: any; currentTarget: any; defaultPrevented?: boolean },
  onClose: () => void,
  isBusy?: boolean
): boolean {
  if (e.defaultPrevented) return false;
  if (shouldBlockBackdropDismiss(isBusy)) return false;
  if (e.target !== e.currentTarget) return false;

  onClose();
  return true;
}

/**
 * Stops click propagation on the dialog panel to ensure clicks inside do not bubble to backdrop
 */
export function stopDialogClickPropagation(
  e: { stopPropagation?: () => void }
): void {
  if (e && typeof e.stopPropagation === 'function') {
    e.stopPropagation();
  }
}

/**
 * Pure Tab/Shift+Tab trapping logic
 * Returns true if the key event was trapped/handled, false otherwise.
 */
export function trapTabKey(
  e: { key: string; shiftKey: boolean; preventDefault: () => void },
  container: HTMLElement | null,
  activeElement: HTMLElement | null = (typeof document !== 'undefined' ? (document.activeElement as HTMLElement) : null)
): boolean {
  if (e.key !== 'Tab') return false;
  if (!container) return false;

  const focusable = getFocusableElements(container);
  if (focusable.length === 0) {
    e.preventDefault();
    return true;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (e.shiftKey) {
    // Shift + Tab: moving backwards
    if (!activeElement || !container.contains(activeElement) || activeElement === first || activeElement === container) {
      e.preventDefault();
      last.focus();
      return true;
    }
  } else {
    // Tab: moving forwards
    if (!activeElement || !container.contains(activeElement) || activeElement === last) {
      e.preventDefault();
      first.focus();
      return true;
    }
  }

  return false;
}

/**
 * Pure Escape key handler
 * Returns true if Escape closed the modal, false if blocked or not Escape
 */
export function handleEscapeKey(
  e: { key: string; preventDefault: () => void; stopPropagation?: () => void },
  onClose: () => void,
  isBusy?: boolean
): boolean {
  if (e.key !== 'Escape') return false;
  if (shouldBlockEscape(isBusy)) return false;

  if (e.stopPropagation) e.stopPropagation();
  e.preventDefault();
  onClose();
  return true;
}

export interface UseModalAccessibilityOptions {
  isOpen: boolean;
  onClose: () => void;
  isBusy?: boolean;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  focusKey?: any; // Re-evaluate focus when this key changes while open (e.g., activeTab in AuthModal)
  autoFocusFirst?: boolean;
}

/**
 * Universal Modal Accessibility Hook
 * Enforces:
 * 1. Opener focus capture and return on close
 * 2. Initial focus entry to first meaningful form control or initialFocusRef
 * 3. Tab & Shift+Tab focus containment (trap)
 * 4. Escape dismissal with protection against closing in-flight operations
 * 5. Re-focus management on nested state/tab transitions
 */
export function useModalAccessibility<T extends HTMLElement = HTMLDivElement>({
  isOpen,
  onClose,
  isBusy = false,
  initialFocusRef,
  focusKey,
  autoFocusFirst = true
}: UseModalAccessibilityOptions) {
  const containerRef = useRef<T>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isBusyRef = useRef(isBusy);
  isBusyRef.current = isBusy;

  // 1. Capture previously focused opener element before opening
  useEffect(() => {
    if (isOpen) {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        openerRef.current = document.activeElement;
      }
    } else {
      // When modal closes, return focus to the opener element
      if (openerRef.current && typeof document !== 'undefined') {
        const opener = openerRef.current;
        openerRef.current = null;
        if (document.contains(opener) && typeof opener.focus === 'function') {
          opener.focus();
        }
      }
    }
  }, [isOpen]);

  // Clean up focus return on unmount
  useEffect(() => {
    return () => {
      if (openerRef.current && typeof document !== 'undefined') {
        const opener = openerRef.current;
        openerRef.current = null;
        if (document.contains(opener) && typeof opener.focus === 'function') {
          opener.focus();
        }
      }
    };
  }, []);

  // 2. Initial focus entry when modal opens or when focusKey changes
  const applyInitialFocus = useCallback(() => {
    if (!isOpen || !containerRef.current) return;

    // A small tick / RAF allows child animations and DOM mounting to settle
    const timer = setTimeout(() => {
      if (!containerRef.current) return;

      // Priority 1: explicitly passed initialFocusRef
      if (initialFocusRef?.current && containerRef.current.contains(initialFocusRef.current)) {
        initialFocusRef.current.focus();
        return;
      }

      if (!autoFocusFirst) return;

      const focusables = getFocusableElements(containerRef.current);
      if (focusables.length === 0) {
        // Fallback: focus dialog container itself
        containerRef.current.focus();
        return;
      }

      // Priority 2: the first field the dialog cannot be completed without (required / data-autofocus).
      // An optional field (a note) never takes focus on open: on a phone that would raise the keyboard
      // over the summary and the actions (ADR-034 §4, WAI-ARIA APG dialog: focus a static element when
      // the first control is not the task).
      const formInput = focusables.find(el =>
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) &&
        (el as HTMLInputElement).type !== 'button' &&
        (el as HTMLInputElement).type !== 'submit' &&
        (el.hasAttribute('required') || el.getAttribute('aria-required') === 'true' || el.hasAttribute('data-autofocus'))
      );

      if (formInput) {
        formInput.focus();
        // Ensure the active input is smoothly visible above virtual keyboards
        if (typeof formInput.scrollIntoView === 'function') {
          formInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        // Priority 3: the dialog itself (tabIndex -1, labelled by its title): the title is announced,
        // no control shows a focus ring it did not earn, and Tab reaches the first control.
        containerRef.current.focus();
      }
    }, 30);

    return () => clearTimeout(timer);
  }, [isOpen, initialFocusRef, autoFocusFirst]);

  // 2.5 Focusin listener to guarantee any clicked or tabbed input scrolls safely into view on mobile keyboard pop
  useEffect(() => {
    if (!isOpen || !containerRef.current) return;

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) &&
        containerRef.current?.contains(target)
      ) {
        // Delay slightly for virtual keyboard animation on iOS/Android
        setTimeout(() => {
          if (document.activeElement === target && typeof target.scrollIntoView === 'function') {
            target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }, 120);
      }
    };

    const container = containerRef.current;
    container.addEventListener('focusin', handleFocusIn);
    return () => {
      container.removeEventListener('focusin', handleFocusIn);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const cleanup = applyInitialFocus();
      return cleanup;
    }
  }, [isOpen, focusKey, applyInitialFocus]);

  // 3. Focus containment (Tab trap) and Escape key listener — topmost layer only
  const stackTokenRef = useRef<symbol>(Symbol('modal'));
  useEffect(() => {
    if (!isOpen) return;
    const token = stackTokenRef.current;
    pushModal(token);

    const handleKeyDown = (e: KeyboardEvent) => {
      // Nested layers: only the most recently opened modal reacts.
      if (!isModalTopmost(token)) return;
      // Check if another nested element stopped propagation
      if (e.defaultPrevented) return;

      if (e.key === 'Escape') {
        handleEscapeKey(e, () => onCloseRef.current(), isBusyRef.current);
        return;
      }

      if (e.key === 'Tab') {
        trapTabKey(e, containerRef.current);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      removeModal(token);
    };
  }, [isOpen]);

  const onBackdropClick = useCallback((e: React.MouseEvent) => {
    handleBackdropClick(e, () => onCloseRef.current(), isBusyRef.current);
  }, []);

  const onDialogClick = useCallback((e: React.MouseEvent) => {
    stopDialogClickPropagation(e);
  }, []);

  return {
    containerRef,
    openerRef,
    handleBackdropClick: onBackdropClick,
    stopDialogPropagation: onDialogClick,
    onBackdropClick,
    onDialogClick
  };
}
