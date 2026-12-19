import type { Cycle, DailyLog, SystemState } from '../../shared/types';
import { setExportInProgress } from '../shared/pwa/formDrafts';

export type ExportPayload = {
  exportedAt: string;
  civilDatesLocked: true;
  cycles: Cycle[];
  logs: DailyLog[];
  reviews: unknown[];
  goals: unknown[];
};

export function buildExportPayload(state: Pick<SystemState, 'cycles' | 'logs'> & {
  reviews?: unknown[];
  goals?: unknown[];
}): ExportPayload {
  return {
    exportedAt: new Date().toISOString(),
    civilDatesLocked: true,
    cycles: state.cycles || [],
    logs: (state.logs || []).map((log) => ({ ...log, date: log.date })),
    reviews: state.reviews || [],
    goals: state.goals || [],
  };
}

function csvEscape(value: unknown): string {
  const text = value == null ? '' : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function buildLogsCsv(logs: DailyLog[]): string {
  const header = ['date', 'cycleId', 'wakeUp', 'workout', 'study', 'journal', 'hardTask', 'specialMission', 'notes'];
  const rows = logs.map((log) =>
    [
      log.date,
      log.cycleId,
      log.wakeUp,
      log.workout,
      log.study,
      log.journal,
      log.hardTask,
      log.specialMission,
      log.notes || '',
    ]
      .map(csvEscape)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadJsonExport(payload: ExportPayload): void {
  setExportInProgress(true);
  try {
    downloadText(`bushido-export-${payload.exportedAt.slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
  } finally {
    setExportInProgress(false);
  }
}

export function downloadCsvExport(logs: DailyLog[]): void {
  setExportInProgress(true);
  try {
    downloadText(`bushido-logs-${new Date().toISOString().slice(0, 10)}.csv`, buildLogsCsv(logs), 'text/csv;charset=utf-8');
  } finally {
    setExportInProgress(false);
  }
}
