/**
 * Sample (demo) data isolation — One Base (ADR-023 §3).
 * Sample data is a read-only preview: it must never prompt decisions, seed records,
 * or hand a streak to a real cycle.
 *
 * Detection is by reserved id only (phase 2A): the client seed uses id `cycle-1`; the server
 * (memory/test) seed uses `sample-cycle-<userId>`. Titles are user text and never decide
 * anything — a real cycle titled «… (نمونه) …» stays a real, writable cycle. The server refuses
 * to create a cycle with a reserved id (`isReservedSampleCycleId`), so no real cycle can carry one.
 * The title marker below is display copy for the seeded sample only.
 */
import type { SystemSettings } from '../types';

export const SAMPLE_CYCLE_ID = 'cycle-1';
/** Prefix of the server-seeded sample cycle id (`sample-cycle-<userId>`). */
export const SAMPLE_CYCLE_ID_PREFIX = 'sample-cycle-';
/** Display marker in the seeded sample title. NOT used for detection. */
export const SAMPLE_TITLE_MARKER = '(نمونه)';

export function isReservedSampleCycleId(id: string | null | undefined): boolean {
  return typeof id === 'string' && (id === SAMPLE_CYCLE_ID || id.startsWith(SAMPLE_CYCLE_ID_PREFIX));
}

export function sampleCycleIdForUser(userId: string): string {
  return `${SAMPLE_CYCLE_ID_PREFIX}${userId}`;
}

export function isSampleCycle(cycle: { id?: string | null; title?: string | null } | null | undefined): boolean {
  if (!cycle) return false;
  return isReservedSampleCycleId(cycle.id);
}

/** All-time records that came with the sample state are cleared when the sample is consumed. */
export function clearSampleRecords<T extends Pick<SystemSettings, 'allTimeMaxStreak' | 'allTimeMaxMasteryDays' | 'allTimeMaxStandardDays'>>(
  settings: T
): T {
  return { ...settings, allTimeMaxStreak: 0, allTimeMaxMasteryDays: 0, allTimeMaxStandardDays: 0 };
}
