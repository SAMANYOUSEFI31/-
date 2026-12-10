/**
 * Sample (demo) data isolation — One Base (ADR-023 §3).
 * Sample data is a read-only preview: it must never prompt decisions, seed records,
 * or hand a streak to a real cycle.
 *
 * Detection is structural: the client seed uses id `cycle-1`; the server seed uses
 * a random id with the fixed sample title marker «(نمونه)». Known limit: a user who
 * types «(نمونه)» into a real title would be treated as sample — a stored flag on
 * Cycle is the follow-up (needs schema change).
 */
import type { SystemSettings } from '../types';

export const SAMPLE_CYCLE_ID = 'cycle-1';
export const SAMPLE_TITLE_MARKER = '(نمونه)';

export function isSampleCycle(cycle: { id?: string | null; title?: string | null } | null | undefined): boolean {
  if (!cycle) return false;
  if (cycle.id === SAMPLE_CYCLE_ID) return true;
  return typeof cycle.title === 'string' && cycle.title.includes(SAMPLE_TITLE_MARKER);
}

/** All-time records that came with the sample state are cleared when the sample is consumed. */
export function clearSampleRecords<T extends Pick<SystemSettings, 'allTimeMaxStreak' | 'allTimeMaxScore' | 'allTimeMaxStandardDays'>>(
  settings: T
): T {
  return { ...settings, allTimeMaxStreak: 0, allTimeMaxScore: 0, allTimeMaxStandardDays: 0 };
}
