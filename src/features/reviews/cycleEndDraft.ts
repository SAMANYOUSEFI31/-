/**
 * The unsent answers of a season-end review (ADR-042 §4). They outlive closing the dialog, going
 * to the open last day and a reload; saving the decision (or deleting the season) clears them.
 * Same store as every other draft, so logout and reset wipe it with the rest.
 */
import { readNamespacedDraft, writeNamespacedDraft } from '../../shared/pwa/formDrafts';

export interface CycleEndAnswers {
  happened: string;
  control: string;
  change: string;
  note: string;
}

export const EMPTY_CYCLE_END_ANSWERS: CycleEndAnswers = { happened: '', control: '', change: '', note: '' };

const FIELDS = Object.keys(EMPTY_CYCLE_END_ANSWERS) as (keyof CycleEndAnswers)[];
const draftId = (cycleId: string) => `cycle-end:${cycleId}`;

export function readCycleEndDraft(ownerId: string | null | undefined, cycleId: string): CycleEndAnswers {
  const answers = { ...EMPTY_CYCLE_END_ANSWERS };
  try {
    const parsed = JSON.parse(readNamespacedDraft(ownerId, draftId(cycleId)) || '{}');
    for (const field of FIELDS) if (typeof parsed?.[field] === 'string') answers[field] = parsed[field];
  } catch {
    // A damaged draft is not worth a broken dialog.
  }
  return answers;
}

export function writeCycleEndDraft(ownerId: string | null | undefined, cycleId: string, answers: CycleEndAnswers): void {
  const hasText = FIELDS.some((field) => answers[field]);
  writeNamespacedDraft(ownerId, draftId(cycleId), hasText ? JSON.stringify(answers) : '');
}

export function clearCycleEndDraft(ownerId: string | null | undefined, cycleId: string): void {
  writeNamespacedDraft(ownerId, draftId(cycleId), '');
}
