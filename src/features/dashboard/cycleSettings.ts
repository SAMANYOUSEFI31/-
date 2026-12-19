import type { Cycle } from '../../../shared/types';

export interface CycleSettingsDraft {
  title: string;
  targetTheme: string;
  customHabitTitle: string;
  customHabitSubtitle: string;
  /** Set only when the fifth habit was picked from the bank in this edit. */
  customHabitBankId?: string | null;
}

/**
 * One Base for editing the current cycle (ADR-026 §2).
 * - Trims every field; empty optional fields become undefined.
 * - Never saves an empty title (falls back to the current one).
 * - Manual rename of the fifth habit clears bank provenance (same rule as the old editor).
 * Meaning is not copied onto logs, so editing it never rewrites past days.
 */
export function applyCycleSettings(cycle: Cycle, draft: CycleSettingsDraft): Cycle {
  const title = draft.title.trim() || cycle.title;
  const targetTheme = draft.targetTheme.trim();
  const habitTitle = draft.customHabitTitle.trim() || undefined;
  const habitSubtitle = draft.customHabitSubtitle.trim() || undefined;
  const titleChanged = habitTitle !== (cycle.customHabitTitle || undefined);
  return {
    ...cycle,
    title,
    targetTheme: targetTheme || cycle.targetTheme,
    customHabitTitle: habitTitle,
    customHabitSubtitle: habitSubtitle,
    customHabitBankId:
      draft.customHabitBankId !== undefined
        ? draft.customHabitBankId
        : titleChanged
          ? null
          : cycle.customHabitBankId,
  };
}

export function draftFromCycle(cycle: Cycle): CycleSettingsDraft {
  return {
    title: cycle.title || '',
    targetTheme: cycle.targetTheme || '',
    customHabitTitle: cycle.customHabitTitle || '',
    customHabitSubtitle: cycle.customHabitSubtitle || '',
  };
}
