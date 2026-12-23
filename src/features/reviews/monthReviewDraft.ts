/**
 * What a month review keeps on this device until it is saved (ADR-046 §3): the answer, and an
 * «ادامهٔ فصل» that still waits for a pass. Paying leaves the app for the bank page, so the request
 * is written down rather than held in memory. Same store as every draft: logout and reset wipe it.
 */
import { readNamespacedDraft, writeNamespacedDraft } from '../../shared/pwa/formDrafts';

type Owner = string | null | undefined;
type MonthDecision = 'continue' | 'adjust';

export interface MonthReviewDraft {
  /** The month the answer is about (its first day). */
  periodStart: string;
  note: string;
}

export interface GoOnRequest {
  cycleId: string;
  periodStart: string;
  periodEnd: string;
  decision: MonthDecision;
  note: string;
  /** The logical day it was asked. */
  askedOn: string;
}

const draftId = (cycleId: string) => `month-review:${cycleId}`;
const GO_ON_ID = 'season-go-on';

function readJson(ownerId: Owner, id: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(readNamespacedDraft(ownerId, id) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null; // A damaged draft is not worth a broken dialog.
  }
}

/** The kept answer for this month; an answer about an earlier month is not carried over. */
export function readMonthNote(ownerId: Owner, cycleId: string, periodStart: string): string {
  const draft = readJson(ownerId, draftId(cycleId));
  return draft?.periodStart === periodStart && typeof draft.note === 'string' ? draft.note : '';
}

export function writeMonthNote(ownerId: Owner, cycleId: string, draft: MonthReviewDraft): void {
  writeNamespacedDraft(ownerId, draftId(cycleId), draft.note ? JSON.stringify(draft) : '');
}

export function readGoOnRequest(ownerId: Owner): GoOnRequest | null {
  const r = readJson(ownerId, GO_ON_ID);
  const fields = ['cycleId', 'periodStart', 'periodEnd', 'decision', 'note', 'askedOn'];
  return r && fields.every((f) => typeof r[f] === 'string') ? (r as unknown as GoOnRequest) : null;
}

export function writeGoOnRequest(ownerId: Owner, request: GoOnRequest | null): void {
  writeNamespacedDraft(ownerId, GO_ON_ID, request ? JSON.stringify(request) : '');
}

/** Clears both for a season; the returned function puts them back (a refused delete). */
export function takeMonthReviewDrafts(ownerId: Owner, cycleId: string): () => void {
  const note = readNamespacedDraft(ownerId, draftId(cycleId));
  const request = readGoOnRequest(ownerId);
  const ownRequest = request?.cycleId === cycleId ? request : null;
  writeNamespacedDraft(ownerId, draftId(cycleId), '');
  if (ownRequest) writeGoOnRequest(ownerId, null);
  return () => {
    if (note) writeNamespacedDraft(ownerId, draftId(cycleId), note);
    if (ownRequest) writeGoOnRequest(ownerId, ownRequest);
  };
}
