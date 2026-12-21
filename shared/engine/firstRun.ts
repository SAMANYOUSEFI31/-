/**
 * First run (ADR-027, brief docs/design/briefs/M4.md) — One Base for who sees the
 * promise screen, when the tour opens automatically, and whether a cycle accepts writes.
 * Sample detection stays in `sampleData.ts` (`isSampleCycle`).
 */
import { isSampleCycle } from './sampleData';

type CycleLike = { id?: string | null; title?: string | null };

/** Owner-approved promise sentence (standalone PRD 2026-12-20 §2, replacing «متن ۱»). Do not edit without a new owner decision. */
export const PROMISE_SENTENCE_FA = 'چهار پایهٔ انسان را حفظ کن، هر روز یک گام در مسیر هدفت بردار، و اگر لغزیدی برگرد.';

export const FIRST_RUN_COPY = {
  start: 'شروع فصل اول',
  viewSample: 'اول نمونه را ببین',
  sampleBar: 'این نمونه است',
  sampleBarAction: 'شروع واقعی',
} as const;

export function hasRealCycle(cycles: readonly CycleLike[] | null | undefined): boolean {
  return Array.isArray(cycles) && cycles.some((c) => !isSampleCycle(c));
}

export function hasSampleCycle(cycles: readonly CycleLike[] | null | undefined): boolean {
  return Array.isArray(cycles) && cycles.some((c) => isSampleCycle(c));
}

/** Storage key for «the owner made a choice on the promise screen» (existing key, kept for continuity). */
export function promiseSeenStorageKey(ownerId: string | null | undefined): string {
  return `bushido_onboarding_create_cycle_seen:${ownerId || 'guest'}`;
}

export function shouldShowPromiseScreen(input: {
  cycles: readonly CycleLike[];
  promiseSeen: boolean;
}): boolean {
  return !input.promiseSeen && !hasRealCycle(input.cycles);
}

/**
 * Wave 3: first tick is the first real action. The tour stays available from
 * settings and never auto-opens over day zero.
 */
export function shouldAutoOpenTour(_input: { cycles: readonly CycleLike[]; tourSeen: boolean }): boolean {
  return false;
}

/** The sample is a read-only preview: no tick, note or review is written into it. */
export function isSampleReadOnly(cycle: CycleLike | null | undefined): boolean {
  return isSampleCycle(cycle);
}

/**
 * Account before real data (owner-delegated decision, owner-decisions row 17):
 * the sample is the only thing usable without an account. A request to start a real
 * cycle (or add a goal) while signed out shows sign-in first; the request survives
 * and continues once signed in. One data path: everything real lives on an account.
 */
export function resolveAccountGate(input: { requested: boolean; signedIn: boolean }): {
  showAuth: boolean;
  showForm: boolean;
} {
  if (!input.requested) return { showAuth: false, showForm: false };
  return input.signedIn ? { showAuth: false, showForm: true } : { showAuth: true, showForm: false };
}
