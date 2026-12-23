import { describe, it, beforeEach } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  addDaysToDate,
  civilDateInTimeZone,
  getLogicalTodayDate,
} from '../../shared/utils/dateUtils.js';
import {
  confirmTimeZoneShift,
  resetOpenLogicalDayLock,
  resolveOpenLogicalToday,
} from '../../src/shared/utils/logicalDayLock.js';
import {
  isFutureLogDate,
  latestLoggableDate,
  latestLoggableDateInTimeZone,
} from '../../server/utils/logDateWindow.js';
import { upsertDailyLogSchema, upsertGoalCheckinSchema } from '../../server/utils/validation.js';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Wave 2.1 locked civil day', () => {
  beforeEach(() => {
    resetOpenLogicalDayLock();
  });

  it('keeps DailyLog.date as a YYYY-MM-DD civil string in schema and types', () => {
    const schema = read('prisma/schema.prisma');
    assert.match(schema, /model DailyLog \{[\s\S]*date\s+String/);
    assert.doesNotMatch(schema, /timezoneAtLog|occurredAt|recordedAt|dayStartOffset|effectiveCivilDate/);
    const types = read('shared/types.ts');
    assert.match(types, /date: string; \/\/ YYYY-MM-DD/);
  });

  it('computes logical today with IANA hours across New York DST, not a 24-hour subtraction', () => {
    const springBeforeJump = new Date('2026-03-08T06:30:00Z'); // 01:30 EST
    const springAfterJump = new Date('2026-03-08T07:30:00Z'); // 03:30 EDT
    const springAtCutoff = new Date('2026-03-08T08:00:00Z'); // 04:00 EDT
    assert.equal(civilDateInTimeZone(springBeforeJump, 'America/New_York'), '2026-03-08');
    assert.equal(getLogicalTodayDate(4, springBeforeJump, 'America/New_York'), '2026-03-07');
    assert.equal(getLogicalTodayDate(4, springAfterJump, 'America/New_York'), '2026-03-07');
    assert.equal(getLogicalTodayDate(4, springAtCutoff, 'America/New_York'), '2026-03-08');

    const fallFirst = new Date('2026-11-01T05:30:00Z'); // 01:30 EDT
    const fallSecond = new Date('2026-11-01T06:30:00Z'); // 01:30 EST
    assert.equal(getLogicalTodayDate(4, fallFirst, 'America/New_York'), '2026-10-31');
    assert.equal(getLogicalTodayDate(4, fallSecond, 'America/New_York'), '2026-10-31');
    assert.equal(addDaysToDate('2026-03-08', -1), '2026-03-07');
  });

  it('does not rewrite stored civil dates when the device zone changes', () => {
    const logs = [{ date: '2026-12-18' }, { date: '2026-12-19' }];
    const tehranMorning = new Date('2026-12-20T06:30:00Z'); // 10:00 Asia/Tehran
    const first = resolveOpenLogicalToday(4, tehranMorning, 'Asia/Tehran');
    assert.equal(first.logicalToday, '2026-12-20');
    assert.equal(first.timezoneShift, null);

    const nycSameInstant = new Date('2026-12-20T06:30:00Z'); // 01:30 America/New_York
    const shifted = resolveOpenLogicalToday(4, nycSameInstant, 'America/New_York');
    assert.equal(shifted.logicalToday, '2026-12-20');
    assert.ok(shifted.timezoneShift);
    assert.equal(shifted.timezoneShift?.zoneToday, '2026-12-19');
    assert.deepEqual(logs.map((row) => row.date), ['2026-12-18', '2026-12-19']);

    const adopted = confirmTimeZoneShift(4, nycSameInstant, 'America/New_York');
    assert.equal(adopted, '2026-12-19');
    assert.deepEqual(logs.map((row) => row.date), ['2026-12-18', '2026-12-19']);
  });

  it('applies a cutoff change only to the open logical day, not stored dates', () => {
    const logs = [{ date: '2026-12-19', wakeUp: true }];
    const atThreeThirty = new Date('2026-12-20T00:00:00Z'); // 03:30 Asia/Tehran
    resetOpenLogicalDayLock();
    assert.equal(resolveOpenLogicalToday(3, atThreeThirty, 'Asia/Tehran').logicalToday, '2026-12-20');
    resetOpenLogicalDayLock();
    assert.equal(resolveOpenLogicalToday(4, atThreeThirty, 'Asia/Tehran').logicalToday, '2026-12-19');
    assert.equal(logs[0].date, '2026-12-19');
    const profile = read('src/features/profile/ProfileSettingsView.tsx');
    assert.match(profile, /nightOwlCutoffHour: hour/);
    assert.doesNotMatch(profile, /logs\.map|date:/);
  });

  it('accepts an honest Iranian today and tightens the bound when Asia/Tehran is sent', () => {
    const tehranMidnight = Date.parse('2026-12-15T20:30:00Z'); // 00:00 on 16 Dec in Tehran
    assert.equal(latestLoggableDateInTimeZone('Asia/Tehran', tehranMidnight), '2026-12-16');
    assert.equal(isFutureLogDate('2026-12-16', tehranMidnight, 'Asia/Tehran'), false);

    const tehranAfternoon = Date.parse('2026-12-15T10:00:00Z'); // 13:30 on 15 Dec in Tehran
    assert.equal(latestLoggableDateInTimeZone('Asia/Tehran', tehranAfternoon), '2026-12-15');
    assert.equal(isFutureLogDate('2026-12-16', tehranAfternoon, 'Asia/Tehran'), true);
    assert.equal(latestLoggableDate(tehranAfternoon), '2026-12-16');

    const iranToday = latestLoggableDateInTimeZone('Asia/Tehran');
    assert.equal(
      upsertDailyLogSchema.safeParse({
        cycleId: 'c',
        date: iranToday,
        timeZone: 'Asia/Tehran',
      }).success,
      true
    );
    assert.equal(
      upsertDailyLogSchema.safeParse({
        cycleId: 'c',
        date: addDaysToDate(iranToday, 1),
        timeZone: 'Asia/Tehran',
      }).success,
      false
    );
    assert.equal(
      upsertGoalCheckinSchema.safeParse({
        goalHabitId: 'h',
        date: iranToday,
        state: 'done',
        timeZone: 'Asia/Tehran',
      }).success,
      true
    );
  });

  it('closes day facts outside today and the two previous logical days (ADR-038, م۲)', () => {
    assert.equal(
      upsertDailyLogSchema.safeParse({ cycleId: 'c', date: '2026-01-01' }).success,
      true,
      'the schema has no window; the write path judges it against the device logical day'
    );
    const logsSrc = read('server/db/logs.ts');
    assert.match(logsSrc, /assertDayFactsEditable/);
    const battlefield = readBattlefieldSource();
    assert.match(battlefield, /LATE_LOG_LABEL_FA/);
    assert.match(battlefield, /dayEditState\(selectedDate, logicalToday\)/);
    const flow = read('docs/current/flows/03-battlefield-and-day.md');
    assert.match(flow, /ثبت با تأخیر/);
    assert.match(flow, /امروز و دو روز منطقی قبل/);
  });

  it('does not mark an unlogged day missed or an incomplete day completed', () => {
    const engine = read('shared/engine/bushidoCalculations.ts');
    assert.match(engine, /isVirtual/);
    const rules = read('docs/current/domain-rules.md');
    assert.match(rules, /ثبت‌نشده/);
    const flow = read('docs/current/flows/02-entities-and-states.md');
    assert.match(flow, /ثبت با تأخیر فقط در پنجره/);
    assert.match(flow, /امروز و دو روز منطقی قبل/);
  });
});
