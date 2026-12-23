import { getRuntimeInFlightCount } from '../../sync/offlineQueueUtils';
import { isAnyOverlayOpen } from '../hooks/useBodyScrollLock';
import { hasDirtyForm, isExportInProgress } from './formDrafts';
import { hasTypedText } from './typedText';

/**
 * "Is it safe to reload the app shell right now?" — the single gate the update
 * manager uses before swapping in a new version (ADR-028).
 *
 * Only things a reload would actually lose count:
 * - a mutation in flight (lives in RAM until the server answers)
 * - focus inside a text field (the user is typing)
 * - text typed into a field that is still on screen, focused or not
 * - any open modal / sheet / dialog (forms and drafts live there)
 *
 * The durable offline queue is NOT a gate: it sits in localStorage and survives
 * reload, then syncs on the next boot.
 */

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export type UpdateBlocker = 'in-flight' | 'form-input' | 'overlay-open' | 'dirty-form' | 'typed-text' | 'export';

/** True when focus is inside a form control or contenteditable field. */
export function hasActiveFormInput(
  doc: Document | null | undefined = typeof document !== 'undefined' ? document : null
): boolean {
  if (!doc) return false;
  const el = doc.activeElement as HTMLElement | null;
  if (!el) return false;
  if (EDITABLE_TAGS.has(el.tagName)) return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest?.('input, textarea, select, [contenteditable="true"]'));
}

export interface UpdateSafetySnapshot {
  safe: boolean;
  blockers: UpdateBlocker[];
}

export function getUpdateSafetySnapshot(
  doc: Document | null | undefined = typeof document !== 'undefined' ? document : null
): UpdateSafetySnapshot {
  const blockers: UpdateBlocker[] = [];
  let inFlight = false;
  try {
    inFlight = getRuntimeInFlightCount() > 0;
  } catch {
    inFlight = false;
  }
  if (inFlight) blockers.push('in-flight');
  if (hasActiveFormInput(doc)) blockers.push('form-input');
  if (isAnyOverlayOpen()) blockers.push('overlay-open');
  if (hasDirtyForm()) blockers.push('dirty-form');
  if (hasTypedText()) blockers.push('typed-text');
  if (isExportInProgress()) blockers.push('export');
  return { safe: blockers.length === 0, blockers };
}

export function isSafeToApplyAppUpdate(doc?: Document | null): boolean {
  return getUpdateSafetySnapshot(doc).safe;
}
