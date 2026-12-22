import type { Cycle, DailyLog, SystemState } from '../../shared/types';
import { downloadBlob } from '../shared/utils/downloadBlob';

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
  /** Lessons marked read in «راهنما» (per lesson: completed, date, note). */
  bootcampProgress: unknown[];
};

export type ExportSource = Pick<SystemState, 'cycles' | 'logs'> & {
  reviews?: unknown[];
  goals?: unknown[];
  goalHabits?: unknown[];
  goalCheckins?: unknown[];
  goalHabitLinks?: unknown[];
  goalPillarLinks?: unknown[];
  bootcampProgress?: unknown[];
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
    bootcampProgress: state.bootcampProgress || [],
  };
}

export function downloadJsonExport(payload: ExportPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `bushido-backup-${payload.exportedAt.slice(0, 10)}.json`);
}
