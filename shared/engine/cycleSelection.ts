/**
 * Which cycle the app shows by default (owner-delegated decision, docs/reference/09 §2 D1).
 *
 * Before: the first cycle in storage/API order (= the oldest by start date), so after a
 * reload a user with an archived first cycle and a live second one landed on the archived
 * one. Rule now (first match wins):
 *   1. the real cycle whose range covers today;
 *   2. a real cycle that ended and still awaits its cycle-end review (the latest one; neither
 *      completed nor put aside by archiving) — the user must be able to close it;
 *   3. the nearest upcoming real cycle;
 *   4. the most recent real cycle (completed);
 *   5. the sample cycle;
 *   6. none ('').
 * Dates decide, not the archive flag (ADR-046 §4).
 * A cycle the user picked explicitly is kept by the callers; this is only the default.
 */
import type { Cycle } from '../types';
import { isSampleCycle } from './sampleData';
import { cycleEndDateFromStart, resolveCycleLengthDays } from '../config/cycleConfig';

type CycleLike = Pick<Cycle, 'id' | 'title' | 'startDate' | 'endDate' | 'isArchived' | 'reportRead'> & {
  lengthDays?: number | null;
};

function endOf(c: CycleLike): string {
  return c.endDate || cycleEndDateFromStart(c.startDate, resolveCycleLengthDays(c));
}

export function pickDefaultCycleId(cycles: readonly CycleLike[] | null | undefined, logicalToday: string): string {
  if (!Array.isArray(cycles) || cycles.length === 0) return '';
  const real = cycles.filter((c) => !isSampleCycle(c));

  const covering = real.find((c) => c.startDate <= logicalToday && logicalToday <= endOf(c));
  if (covering) return covering.id;

  const awaiting = real
    .filter((c) => !c.isArchived && !c.reportRead && endOf(c) < logicalToday)
    .sort((a, b) => endOf(b).localeCompare(endOf(a)))[0];
  if (awaiting) return awaiting.id;

  const upcoming = real
    .filter((c) => c.startDate > logicalToday)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  if (upcoming) return upcoming.id;

  const latest = [...real].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
  if (latest) return latest.id;

  return cycles[0].id;
}
