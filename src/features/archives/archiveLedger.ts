import type { Cycle, DailyLog } from '../../../shared/types';
import { computeDailyProperties } from '../../../shared/engine/bushidoCalculations';
import { isVirtualIncompletePlaceholder } from '../../../shared/engine/incompleteAutopsy';
import { addDaysToDate, daysBetween, formatPersianDate } from '../../../shared/utils/dateUtils';
import { normalizeSearchText, toEnglishDigits, toPersianDigits } from '../../../shared/utils/numberUtils';

/** Labeled day status on «سوابق». Unlogged is not incomplete. */
export type ArchiveDayKind = 'mastery' | 'standard' | 'incomplete' | 'reviewed' | 'unlogged';

export interface ArchiveDayRow {
  id: string;
  date: string;
  kind: ArchiveDayKind;
  label: string;
  habitsCount: number;
  score: number;
  mission: boolean;
  note: string;
  antidote: string;
  failureTime: string;
  canOpenAutopsy: boolean;
}

export const ARCHIVE_STATUS_FILTERS = [
  { id: 'all', label: 'همه' },
  { id: 'standard', label: 'روز استاندارد' },
  { id: 'mastery', label: 'کمال تعهد' },
  { id: 'incomplete', label: 'روز ناقص' },
  { id: 'reviewed', label: 'مرورشده' },
  { id: 'unlogged', label: 'ثبت‌نشده' },
] as const;

export type ArchiveStatusFilter = (typeof ARCHIVE_STATUS_FILTERS)[number]['id'];

export interface ArchiveLedgerCounts {
  standard: number;
  mastery: number;
  incomplete: number;
  reviewed: number;
  unlogged: number;
}

const KIND_LABEL: Record<ArchiveDayKind, string> = {
  mastery: 'کمال تعهد',
  standard: 'روز استاندارد',
  incomplete: 'روز ناقص',
  reviewed: 'مرورشده',
  unlogged: 'ثبت‌نشده',
};

function trimmed(value?: string | null): string {
  return value?.trim() ?? '';
}

function cycleLogsFor(cycle: Cycle, logs: DailyLog[]): DailyLog[] {
  return logs.filter(
    (log) => log.cycleId === cycle.id || (log.date >= cycle.startDate && log.date <= cycle.endDate)
  );
}

/** Last past day inside the cycle, or null when today is still the first day (or earlier). */
export function pastLedgerEnd(cycle: Cycle, logicalToday: string): string | null {
  if (logicalToday <= cycle.startDate) return null;
  const last = logicalToday > cycle.endDate ? cycle.endDate : addDaysToDate(logicalToday, -1);
  if (last < cycle.startDate) return null;
  return last;
}

function blankDay(cycleId: string, date: string): DailyLog {
  return {
    id: `virtual-${date}`,
    cycleId,
    date,
    wakeUp: false,
    workout: false,
    study: false,
    journal: false,
    hardTask: false,
    specialMission: false,
    isVirtual: true,
  };
}

function kindFor(log: DailyLog, score: number, statusType: string): ArchiveDayKind {
  const unlogged = !log.isSyncing && isVirtualIncompletePlaceholder(log);
  if (unlogged || statusType === 'unlogged') return 'unlogged';
  if (score === 10) return 'mastery';
  if (statusType === 'standard') return 'standard';
  if (statusType === 'reviewed') return 'reviewed';
  return 'incomplete';
}

/**
 * Past days of one cycle, newest first. Today is omitted: its ticks belong on the battlefield.
 * A missing row is «ثبت‌نشده», never «روز ناقص».
 */
export function buildArchiveLedger(cycle: Cycle, logs: DailyLog[], logicalToday: string): ArchiveDayRow[] {
  const end = pastLedgerEnd(cycle, logicalToday);
  if (!end) return [];

  const cycleLogs = cycleLogsFor(cycle, logs);
  const rows: ArchiveDayRow[] = [];
  let cursor = cycle.startDate;
  let guard = 0;

  while (cursor <= end && guard < 400) {
    const existing = cycleLogs.find(
      (log) => log.date === cursor && !isVirtualIncompletePlaceholder(log)
    );
    const log = existing ?? blankDay(cycle.id, cursor);
    const computed = computeDailyProperties(log, cycleLogs, logicalToday, cycle.startDate);
    const kind = kindFor(log, computed.score, computed.statusType);
    const note = trimmed(log.failureReason);
    const antidote = trimmed(log.countermeasure) || trimmed(log.autopsyNotes);

    rows.push({
      id: log.id,
      date: log.date,
      kind,
      label: KIND_LABEL[kind],
      habitsCount: kind === 'unlogged' ? 0 : computed.habitsCount,
      score: kind === 'unlogged' ? 0 : computed.score,
      mission: kind !== 'unlogged' && Boolean(log.specialMission),
      note,
      antidote,
      failureTime: trimmed(log.failureTime),
      canOpenAutopsy: kind === 'incomplete' || kind === 'reviewed',
    });

    cursor = addDaysToDate(cursor, 1);
    guard += 1;
  }

  rows.sort((a, b) => b.date.localeCompare(a.date));
  return rows;
}

export function countArchiveLedger(rows: ArchiveDayRow[]): ArchiveLedgerCounts {
  const count = (kind: ArchiveDayKind) => rows.filter((row) => row.kind === kind).length;
  return {
    standard: count('standard'),
    mastery: count('mastery'),
    incomplete: count('incomplete'),
    reviewed: count('reviewed'),
    unlogged: count('unlogged'),
  };
}

export function queryAsksForToday(query: string): boolean {
  const qNorm = normalizeSearchText(query);
  return qNorm === 'امروز' || qNorm === 'روز جاری' || qNorm === 'today';
}

function rowMatchesQuery(row: ArchiveDayRow, log: DailyLog | undefined, query: string, cycleStart: string): boolean {
  if (!query.trim()) return true;
  if (queryAsksForToday(query)) return false;

  const qNorm = normalizeSearchText(query.trim());
  const qDigitsEn = toEnglishDigits(qNorm);
  const dayNumber = Math.max(1, daysBetween(cycleStart, row.date) + 1);
  const dayEn = String(dayNumber);
  const dayFa = toPersianDigits(dayNumber);

  if (
    qDigitsEn === dayEn ||
    qNorm === `روز ${dayEn}` ||
    qNorm === `روز ${dayFa}` ||
    qNorm.includes(`روز ${dayEn}`) ||
    qNorm.includes(`روز ${dayFa}`)
  ) {
    return true;
  }

  const persianFull = normalizeSearchText(formatPersianDate(row.date, { withWeekday: true }));
  const persianShort = normalizeSearchText(formatPersianDate(row.date));
  if (persianFull.includes(qNorm) || persianShort.includes(qNorm) || row.date.includes(qDigitsEn)) {
    return true;
  }

  if (row.kind === 'unlogged') {
    return qNorm.includes('ثبت') || qNorm.includes('نشده') || qNorm.includes('unlogged');
  }

  if (
    (qNorm.includes('استاندارد') || qNorm.includes('standard')) &&
    (row.kind === 'standard' || row.kind === 'mastery')
  ) {
    return true;
  }
  if (
    (qNorm.includes('کمال') || qNorm.includes('شاهکار') || qNorm.includes('10/10') || qNorm.includes('۱۰ از ۱۰')) &&
    row.kind === 'mastery'
  ) {
    return true;
  }
  if (
    (qNorm.includes('ناقص') || qNorm.includes('incomplete') || qNorm.includes('سوخته') || qNorm.includes('شکست')) &&
    row.kind === 'incomplete'
  ) {
    return true;
  }
  if (
    (qNorm.includes('کالبدشکافی') || qNorm.includes('مرور') || qNorm.includes('حل') || qNorm.includes('resolved')) &&
    row.kind === 'reviewed'
  ) {
    return true;
  }

  const scoreEn = String(row.score);
  const scoreFa = toPersianDigits(row.score);
  if (qDigitsEn === scoreEn || qNorm === `امتیاز ${scoreEn}` || qNorm === `امتیاز ${scoreFa}`) {
    return true;
  }

  if (!log) return false;

  if ((qNorm.includes('سحر') || qNorm.includes('بیدار') || qNorm.includes('wakeup')) && log.wakeUp) return true;
  if ((qNorm.includes('ورزش') || qNorm.includes('تمرین') || qNorm.includes('workout')) && log.workout) return true;
  if ((qNorm.includes('مطالعه') || qNorm.includes('کتاب') || qNorm.includes('study')) && log.study) return true;
  if ((qNorm.includes('ژورنال') || qNorm.includes('یادداشت') || qNorm.includes('journal')) && log.journal) return true;
  if ((qNorm.includes('عادت پنجم') || qNorm.includes('عمیق') || qNorm.includes('hard')) && log.hardTask) return true;
  if ((qNorm.includes('ماموریت') || qNorm.includes('ویژه') || qNorm.includes('mission')) && log.specialMission) {
    return true;
  }

  const blob = [log.failureReason, log.notes, log.countermeasure, log.autopsyNotes, log.failureTime]
    .map((part) => normalizeSearchText(part))
    .join(' ');
  return blob.includes(qNorm);
}

export function filterArchiveRows(
  rows: ArchiveDayRow[],
  logs: DailyLog[],
  filter: ArchiveStatusFilter,
  query: string,
  cycleStart: string
): ArchiveDayRow[] {
  const byId = new Map(logs.map((log) => [log.id, log]));
  return rows.filter((row) => {
    if (filter !== 'all' && row.kind !== filter) return false;
    return rowMatchesQuery(row, byId.get(row.id), query, cycleStart);
  });
}
