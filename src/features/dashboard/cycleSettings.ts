import type { Cycle } from '../../../shared/types';

export interface CycleSettingsDraft {
  title: string;
  targetTheme: string;
}

/**
 * One Base for editing the current cycle (ADR-026 §2).
 * - Trims every field; empty optional fields become undefined.
 * - Never saves an empty title (falls back to the current one).
 * Meaning is not copied onto logs, so editing it never rewrites past days.
 */
export function applyCycleSettings(cycle: Cycle, draft: CycleSettingsDraft): Cycle {
  const title = draft.title.trim() || cycle.title;
  const targetTheme = draft.targetTheme.trim();
  return {
    ...cycle,
    title,
    targetTheme: targetTheme || cycle.targetTheme,
  };
}

export function draftFromCycle(cycle: Cycle): CycleSettingsDraft {
  return {
    title: cycle.title || '',
    targetTheme: cycle.targetTheme || '',
  };
}
