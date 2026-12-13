/**
 * Guest persistence for goals and reviews.
 *
 * A guest (no account yet — the default first-run path, ADR-027: sign-in comes after first
 * value) keeps cycles and logs in `bushido_state_guest`, but goals, goal habits, check-ins,
 * links and reviews lived only in React state: a reload silently lost them (a goal vanished,
 * a weekly decision was asked again). Data-safety rule 1: user input is never silently lost.
 *
 * One key holds the whole bundle so a write is atomic. Only the guest partition uses this;
 * signed-in users hydrate from the server.
 */
import type { Goal, GoalCheckin, GoalHabit, GoalHabitLink, GoalPillarLink, Review } from '../types';
import { safeGetLocalStorage, safeSetLocalStorage, safeRemoveLocalStorage } from './storageCore';

export const GUEST_DOMAIN_STORAGE_KEY = 'bushido_guest_domain_v1';

export interface GuestDomain {
  reviews: Review[];
  goals: Goal[];
  goalHabits: GoalHabit[];
  goalCheckins: GoalCheckin[];
  goalHabitLinks: GoalHabitLink[];
  goalPillarLinks: GoalPillarLink[];
}

export const EMPTY_GUEST_DOMAIN: GuestDomain = {
  reviews: [],
  goals: [],
  goalHabits: [],
  goalCheckins: [],
  goalHabitLinks: [],
  goalPillarLinks: [],
};

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as T[]) : []);

export function loadGuestDomain(): GuestDomain {
  const raw = safeGetLocalStorage(GUEST_DOMAIN_STORAGE_KEY);
  if (!raw) return { ...EMPTY_GUEST_DOMAIN };
  try {
    const parsed = JSON.parse(raw) as Partial<Record<keyof GuestDomain, unknown>>;
    return {
      reviews: arr<Review>(parsed.reviews),
      goals: arr<Goal>(parsed.goals),
      goalHabits: arr<GoalHabit>(parsed.goalHabits),
      goalCheckins: arr<GoalCheckin>(parsed.goalCheckins),
      goalHabitLinks: arr<GoalHabitLink>(parsed.goalHabitLinks),
      goalPillarLinks: arr<GoalPillarLink>(parsed.goalPillarLinks),
    };
  } catch {
    return { ...EMPTY_GUEST_DOMAIN };
  }
}

export function saveGuestDomain(domain: GuestDomain): void {
  const empty = Object.values(domain).every((list) => list.length === 0);
  if (empty) {
    safeRemoveLocalStorage(GUEST_DOMAIN_STORAGE_KEY);
    return;
  }
  safeSetLocalStorage(GUEST_DOMAIN_STORAGE_KEY, JSON.stringify(domain));
}

export function clearGuestDomain(): void {
  safeRemoveLocalStorage(GUEST_DOMAIN_STORAGE_KEY);
}
