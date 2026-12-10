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
  customHabitTitle: string;
  customHabitSubtitle: string;
  customHabitBankId: string | null;
}

export const CREATE_CYCLE_DRAFT_PREFIX = 'bushido_create_cycle_draft:';

export function createCycleDraftKey(ownerId: string | null | undefined): string {
  return `${CREATE_CYCLE_DRAFT_PREFIX}${ownerId || 'guest'}`;
}

export function isCreateCycleDraftEmpty(draft: CreateCycleDraft | null | undefined): boolean {
  if (!draft) return true;
  return (
    !draft.targetTheme?.trim() &&
    !draft.customHabitTitle?.trim() &&
    !draft.customHabitSubtitle?.trim() &&
    !draft.customHabitBankId &&
    !draft.title?.trim() &&
    !draft.startDate
  );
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
      customHabitTitle: str(parsed.customHabitTitle),
      customHabitSubtitle: str(parsed.customHabitSubtitle),
      customHabitBankId: typeof parsed.customHabitBankId === 'string' ? parsed.customHabitBankId : null,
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
