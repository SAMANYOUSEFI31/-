import type { Cycle, DailyLog, SystemState } from '../../shared/types';
import { setExportInProgress } from '../shared/pwa/formDrafts';

/**
 * «نسخهٔ پشتیبان داده‌ها» (PRD 4.2, الف۳): one JSON file of everything the user wrote, built on this
 * device (works offline), offered only in «بیشتر» › حساب › «حریم خصوصی و داده‌ها». There is no
 * import path anywhere (client or server); the file is the user's copy, not a restore format.
 * CSV was dropped: it held only daily rows, so it was a partial copy presented as an export.
 */
export const EXPORT_FORMAT_VERSION = 2;

export type ExportPayload = {
  format: 'bushido-account-backup';
  formatVersion: typeof EXPORT_FORMAT_VERSION;
  exportedAt: string;
  civilDatesLocked: true;
  cycles: Cycle[];
  logs: DailyLog[];
  reviews: unknown[];
  goals: unknown[];
  goalHabits: unknown[];
  goalCheckins: unknown[];
  goalHabitLinks: unknown[];
  goalPillarLinks: unknown[];
};

export type ExportSource = Pick<SystemState, 'cycles' | 'logs'> & {
  reviews?: unknown[];
  goals?: unknown[];
  goalHabits?: unknown[];
  goalCheckins?: unknown[];
  goalHabitLinks?: unknown[];
  goalPillarLinks?: unknown[];
};

export function buildExportPayload(state: ExportSource): ExportPayload {
  return {
    format: 'bushido-account-backup',
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    civilDatesLocked: true,
    cycles: state.cycles || [],
    logs: (state.logs || []).map((log) => ({ ...log, date: log.date })),
    reviews: state.reviews || [],
    goals: state.goals || [],
    goalHabits: state.goalHabits || [],
    goalCheckins: state.goalCheckins || [],
    goalHabitLinks: state.goalHabitLinks || [],
    goalPillarLinks: state.goalPillarLinks || [],
  };
}

export function downloadJsonExport(payload: ExportPayload): void {
  setExportInProgress(true);
  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bushido-backup-${payload.exportedAt.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } finally {
    setExportInProgress(false);
  }
}
