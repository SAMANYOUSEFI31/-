/**
 * Create-cycle draft (ADR-027 §4): user input survives closing the form, opening sign-in,
 * a 401 or a server rollback. Only a successful create clears it. Scoped per owner.
 */
import { safeGetLocalStorage, safeRemoveLocalStorage, safeSetLocalStorage } from '../../sync/storageUtils';

export interface CreateCycleDraft {
  lengthDays?: number;
  /** Set only when the user typed their own title (otherwise the default is recomputed). */
  title?: string | null;
  /** Set only when the user picked a date (otherwise the default is recomputed). */
  startDate?: string | null;
  targetTheme: string;
  /** «مأموریت این فصل» as typed, one character included (never dropped silently). */
  mission?: { text: string; daysOfWeek: number[] } | null;
}

export const CREATE_CYCLE_DRAFT_PREFIX = 'bushido_create_cycle_draft:';

export function createCycleDraftKey(ownerId: string | null | undefined): string {
  return `${CREATE_CYCLE_DRAFT_PREFIX}${ownerId || 'guest'}`;
}

export function isCreateCycleDraftEmpty(draft: CreateCycleDraft | null | undefined): boolean {
  if (!draft) return true;
  return (
    !draft.targetTheme?.trim() &&
    !draft.mission?.text.trim() &&
    !draft.title?.trim() &&
    !draft.startDate
  );
}

function readMission(value: unknown): CreateCycleDraft['mission'] {
  const raw = value as { text?: unknown; daysOfWeek?: unknown } | null | undefined;
  if (typeof raw?.text !== 'string' || !raw.text) return null;
  const days = Array.isArray(raw.daysOfWeek)
    ? raw.daysOfWeek.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6)
    : [];
  return { text: raw.text, daysOfWeek: days.length ? days : [0, 1, 2, 3, 4, 5, 6] };
}

export function readCreateCycleDraft(ownerId: string | null | undefined): CreateCycleDraft | null {
  const raw = safeGetLocalStorage(createCycleDraftKey(ownerId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CreateCycleDraft> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    return {
      lengthDays: typeof parsed.lengthDays === 'number' ? parsed.lengthDays : undefined,
      title: typeof parsed.title === 'string' ? parsed.title : null,
      startDate: typeof parsed.startDate === 'string' ? parsed.startDate : null,
      targetTheme: str(parsed.targetTheme),
      mission: readMission(parsed.mission),
    };
  } catch {
    return null;
  }
}

export function writeCreateCycleDraft(ownerId: string | null | undefined, draft: CreateCycleDraft): void {
  if (isCreateCycleDraftEmpty(draft)) {
    safeRemoveLocalStorage(createCycleDraftKey(ownerId));
    return;
  }
  safeSetLocalStorage(createCycleDraftKey(ownerId), JSON.stringify(draft));
}

export function clearCreateCycleDraft(ownerId: string | null | undefined): void {
  safeRemoveLocalStorage(createCycleDraftKey(ownerId));
}
