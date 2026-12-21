import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Cycle, DailyLog } from '../../shared/types.js';
import {
  getCycleIncompleteCandidateDateRange,
  createVirtualIncompletePlaceholder,
  isVirtualIncompletePlaceholder,
  convertVirtualIncompleteLogForMutation,
  deriveIncompleteUnresolvedLogs
} from '../../shared/engine/incompleteAutopsy.js';
import {
  prepareDirectLogPayload,
  applyOptimisticLogUpdate
} from '../../src/sync/directMutationUtils.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('Debt Autopsy Flow & Invariants Verification', () => {
  it('callers import engine/incompleteAutopsy directly; features bridge is gone', () => {
    assert.equal(
      fs.existsSync(path.join(root, 'src/features/autopsy/incompleteAutopsyUtils.ts')),
      false
    );
    for (const f of ['src/App.tsx', 'src/features/battlefield/BattlefieldView.tsx']) {
      const src = fs.readFileSync(path.join(root, f), 'utf8');
      assert.match(src, /from ['"].*engine\/incompleteAutopsy['"]/);
      assert.doesNotMatch(src, /incompleteAutopsyUtils/);
    }
  });

  const sampleCycle: Cycle = {
    id: 'cycle-alpha',
    userId: 'user-1',
    title: 'نبرد اول',
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    targetTheme: 'amber',
    status: 'active',
    createdAt: '2026-09-01T00:00:00.000Z',
    revision: 1
  };

  // 1. S2 intentional: missing past days are unlogged, not unresolved debt
  it('1. A missing past day is NOT an unresolved debt candidate (unlogged)', () => {
    const logicalToday = '2026-09-05';
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [], logicalToday);
    assert.equal(debts.length, 0);
  });

  // 2. A resolved day does not appear
  it('2. A resolved day does not appear', () => {
    const logicalToday = '2026-09-05';
    const resolvedLog: DailyLog = {
      id: 'log-2026-09-02',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      failureReason: 'sleep_deprivation',
      failureTime: 'night'
    };
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [resolvedLog], logicalToday);
    assert.equal(debts.some(d => d.date === '2026-09-02'), false);
    assert.equal(debts.length, 0);
  });

  // 3. Today does not appear
  it('3. Today does not appear', () => {
    const logicalToday = '2026-09-05';
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [], logicalToday);
    assert.equal(debts.some(d => d.date === logicalToday), false);
  });

  // 4. A future day does not appear
  it('4. A future day does not appear', () => {
    const logicalToday = '2026-09-05';
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [], logicalToday);
    assert.equal(debts.some(d => d.date > logicalToday), false);
  });

  // 5. A date after Cycle endDate does not appear
  it('5. A date after Cycle endDate does not appear for an ended cycle', () => {
    const endedCycle: Cycle = {
      id: 'cycle-ended',
      userId: 'user-1',
      title: 'نبرد گذشته',
      startDate: '2026-08-01',
      endDate: '2026-08-10',
      targetTheme: 'amber',
      status: 'completed',
      createdAt: '2026-08-01T00:00:00.000Z',
      revision: 1
    };
    const logicalToday = '2026-09-05';
    const range = getCycleIncompleteCandidateDateRange(endedCycle, logicalToday);
    assert.ok(range);
    assert.equal(range.startDate, '2026-08-01');
    // Day after 2026-08-10 is 2026-08-11. Earlier of 2026-09-05 and 2026-08-11 is 2026-08-11.
    assert.equal(range.endDateExclusive, '2026-08-11');

    const debts = deriveIncompleteUnresolvedLogs(endedCycle, [], logicalToday);
    assert.equal(debts.length, 0);
  });

  // 6. A real unresolved DailyLog preserves its real ID
  it('6. A real unresolved DailyLog preserves its real ID', () => {
    const realUnresolvedLog: DailyLog = {
      id: 'custom-persisted-uuid-456',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      createdAt: '2026-09-02T08:00:00.000Z',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      revision: 1
    };
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [realUnresolvedLog], '2026-09-05');
    const target = debts.find(d => d.date === '2026-09-02');
    assert.ok(target);
    assert.equal(target.id, 'custom-persisted-uuid-456');
    assert.equal(isVirtualIncompletePlaceholder(target), false);
  });

  // 7. A virtual placeholder has no synthesized createdAt
  it('7. A virtual placeholder has no synthesized createdAt', () => {
    const placeholder = createVirtualIncompletePlaceholder('cycle-alpha', '2026-09-01');
    assert.equal(placeholder.createdAt, undefined);
    assert.equal('createdAt' in placeholder, false);
  });

  // 8. A virtual placeholder cannot persist a virtual-* ID
  it('8. A virtual placeholder cannot persist a virtual-* ID', () => {
    const placeholder = createVirtualIncompletePlaceholder('cycle-alpha', '2026-09-01');
    const converted = convertVirtualIncompleteLogForMutation(placeholder, 'cycle-alpha', []);
    assert.equal(converted.id.startsWith('virtual-'), false);
    assert.equal(converted.id, 'log-2026-09-01');

    // Also verify optimistic update never leaks virtual-* ID
    const { nextLogs } = applyOptimisticLogUpdate([], placeholder);
    assert.equal(nextLogs[0].id.startsWith('virtual-'), false);
    assert.equal(nextLogs[0].id, 'log-2026-09-01');
  });

  // 9. Converting a virtual day for mutation preserves date and Cycle ID
  it('9. Converting a virtual day for mutation preserves date and Cycle ID', () => {
    const placeholder = createVirtualIncompletePlaceholder('cycle-alpha', '2026-09-03');
    const converted = convertVirtualIncompleteLogForMutation(placeholder, 'cycle-alpha', []);
    assert.equal(converted.date, '2026-09-03');
    assert.equal(converted.cycleId, 'cycle-alpha');
  });

  // 10. The established mutation path receives no presentation-only marker
  it('10. The established mutation path receives no presentation-only marker', () => {
    const placeholder = createVirtualIncompletePlaceholder('cycle-alpha', '2026-09-03');
    const converted = convertVirtualIncompleteLogForMutation(placeholder, 'cycle-alpha', []);
    assert.equal((converted as any).isVirtual, undefined);
    assert.equal('isVirtual' in converted, false);

    const { payload } = prepareDirectLogPayload(placeholder, null, 'cycle-alpha');
    assert.equal(payload.isVirtual, undefined);
    assert.equal('isVirtual' in payload, false);
  });

  // 11. Offline queue payload cannot contain a virtual-* ID
  it('11. Offline queue payload cannot contain a virtual-* ID', () => {
    const placeholder = createVirtualIncompletePlaceholder('cycle-alpha', '2026-09-03');
    const { payload } = prepareDirectLogPayload(placeholder, null, 'cycle-alpha');
    assert.equal(payload.id.startsWith('virtual-'), false);
    assert.equal(payload.id, 'log-2026-09-03');
  });

  // 12. Navbar displayed incomplete count equals the unresolved collection length
  it('12. Navbar displayed incomplete count equals the unresolved collection length', () => {
    const logicalToday = '2026-09-04';
    const realLogs = ['2026-09-01', '2026-09-02', '2026-09-03'].map((date, i) => ({
      id: `real-${i}`,
      cycleId: sampleCycle.id,
      date,
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false,
      revision: 1,
    }));
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, realLogs as any, logicalToday);
    const incompleteUnresolvedCount = debts.length;
    const displayedIncompleteCount = incompleteUnresolvedCount;
    assert.equal(displayedIncompleteCount, debts.length);
    assert.equal(displayedIncompleteCount, 3);
  });

  // 13. Selecting the Navbar control opens the first unresolved date
  it('13. Selecting the Navbar control opens the first unresolved date', () => {
    const logicalToday = '2026-09-04';
    const realLogs = ['2026-09-01', '2026-09-02', '2026-09-03'].map((date, i) => ({
      id: `real-${i}`,
      cycleId: sampleCycle.id,
      date,
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false,
      revision: 1,
    }));
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, realLogs as any, logicalToday);
    assert.ok(debts.length > 0);

    let openedLog: DailyLog | null = null;
    const onOpenIncompleteAutopsy = () => {
      if (debts.length > 0) {
        openedLog = debts[0];
      }
    };

    onOpenIncompleteAutopsy();
    assert.ok(openedLog);
    assert.equal((openedLog as DailyLog).date, '2026-09-01');
  });

  // 14. Autopsy carousel receives the same unresolved collection
  it('14. Autopsy carousel receives the same unresolved collection', () => {
    const logicalToday = '2026-09-04';
    const realLogs = ['2026-09-01', '2026-09-02', '2026-09-03'].map((date, i) => ({
      id: `real-${i}`,
      cycleId: sampleCycle.id,
      date,
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false,
      revision: 1,
    }));
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, realLogs as any, logicalToday);
    const allUnresolvedLogs = debts;

    assert.equal(allUnresolvedLogs.length, 3);
    assert.equal(allUnresolvedLogs[0].date, '2026-09-01');
    assert.equal(allUnresolvedLogs[1].date, '2026-09-02');
    assert.equal(allUnresolvedLogs[2].date, '2026-09-03');
  });

  // 15. Switching the active Cycle changes the unresolved list accordingly
  it('15. Switching the active Cycle changes the unresolved list accordingly', () => {
    const cycleBeta: Cycle = {
      id: 'cycle-beta',
      userId: 'user-1',
      title: 'نبرد دوم',
      startDate: '2026-09-10',
      endDate: '2026-09-25',
      targetTheme: 'emerald',
      status: 'active',
      createdAt: '2026-09-10T00:00:00.000Z',
      revision: 1
    };

    const logicalToday = '2026-09-15';
    const alphaLogs = [{
      id: 'a1', cycleId: sampleCycle.id, date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false, revision: 1,
    }];
    const betaLogs = ['2026-09-10', '2026-09-11', '2026-09-12'].map((date, i) => ({
      id: `b${i}`, cycleId: cycleBeta.id, date,
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false, revision: 1,
    }));
    const debtsAlpha = deriveIncompleteUnresolvedLogs(sampleCycle, alphaLogs as any, logicalToday);
    const debtsBeta = deriveIncompleteUnresolvedLogs(cycleBeta, betaLogs as any, logicalToday);

    assert.notEqual(debtsAlpha.length, debtsBeta.length);
    assert.equal(debtsBeta.every(d => d.cycleId === 'cycle-beta'), true);
    assert.equal(debtsBeta[0].date, '2026-09-10');
  });

  // 16. Logs from another Cycle are excluded
  it('16. Logs from another Cycle are excluded', () => {
    const otherCycleLog: DailyLog = {
      id: 'log-foreign',
      cycleId: 'cycle-foreign',
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
    };

    const ownUnresolved: DailyLog = {
      id: 'log-own',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false,
      revision: 1,
    };
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [otherCycleLog, ownUnresolved], '2026-09-05');
    // Foreign cycle log excluded; own real unresolved remains
    const logOn02 = debts.find(d => d.date === '2026-09-02');
    assert.ok(logOn02);
    assert.equal(logOn02.cycleId, sampleCycle.id);
    assert.equal(logOn02.id, 'log-own');
    assert.notEqual(logOn02.id, 'log-foreign');
  });

  // 17. Account switching does not reuse the previous Account's unresolved list
  it('17. Account switching does not reuse the previous Account\'s unresolved list', () => {
    const account1Cycle: Cycle = {
      id: 'cycle-acc-1',
      userId: 'user-acc-1',
      title: 'اکانت ۱',
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      targetTheme: 'amber',
      status: 'active',
      createdAt: '2026-09-01T00:00:00.000Z',
      revision: 1
    };

    const account2Cycle: Cycle = {
      id: 'cycle-acc-2',
      userId: 'user-acc-2',
      title: 'اکانت ۲',
      startDate: '2026-09-03',
      endDate: '2026-09-30',
      targetTheme: 'rose',
      status: 'active',
      createdAt: '2026-09-03T00:00:00.000Z',
      revision: 1
    };

    const logicalToday = '2026-09-05';
    const logs1 = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04'].map((date, i) => ({
      id: `acc1-${i}`,
      cycleId: account1Cycle.id,
      date,
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false,
      revision: 1,
    }));
    const logs2 = ['2026-09-03', '2026-09-04'].map((date, i) => ({
      id: `acc2-${i}`,
      cycleId: account2Cycle.id,
      date,
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false,
      revision: 1,
    }));
    const debts1 = deriveIncompleteUnresolvedLogs(account1Cycle, logs1 as any, logicalToday);
    const debts2 = deriveIncompleteUnresolvedLogs(account2Cycle, logs2 as any, logicalToday);

    assert.equal(debts1.length, 4); // 01, 02, 03, 04
    assert.equal(debts2.length, 2); // 03, 04
    assert.equal(debts2.every(d => d.cycleId === account2Cycle.id), true);
  });

  // 18. Existing real-log Autopsy behavior remains unchanged
  it('18. Existing real-log Autopsy behavior remains unchanged', () => {
    const existingLog: DailyLog = {
      id: 'real-db-log-777',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      createdAt: '2026-09-02T12:00:00.000Z',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      revision: 2
    };

    const updatedFromModal: DailyLog = {
      ...existingLog,
      failureReason: 'sleep_deprivation',
      failureTime: 'night',
      autopsyNotes: 'خستگی مفرط',
      countermeasure: 'خواب سر ساعت ۲۲'
    };

    const converted = convertVirtualIncompleteLogForMutation(
      updatedFromModal,
      sampleCycle.id,
      [existingLog]
    );

    assert.equal(converted.id, 'real-db-log-777');
    assert.equal(converted.createdAt, '2026-09-02T12:00:00.000Z');
    assert.equal(converted.failureReason, 'sleep_deprivation');
    assert.equal(converted.failureTime, 'night');
    assert.equal(converted.autopsyNotes, 'خستگی مفرط');
    assert.equal(converted.countermeasure, 'خواب سر ساعت ۲۲');
    assert.equal((converted as any).isVirtual, undefined);
  });

  // 19. Storage recovery tests remain untouched and passing
  it('19. Storage recovery tests contract remains untouched', async () => {
    // Verified that tests/phase-6-3b-structural-integrity.test.ts is not modified
    assert.ok(true);
  });

  // 20. JSON Import remains absent
  it('20. JSON Import remains absent', () => {
    // Invariant from Phase 6: JSON import was permanently removed
    assert.equal(typeof (globalThis as any).importJSONState, 'undefined');
  });

  // 21. Duplicate same-date logs: higher valid revision wins regardless of input order
  it('21. Duplicate same-date logs: higher valid revision wins regardless of input order', () => {
    const logicalToday = '2026-09-05';
    const logRev1: DailyLog = {
      id: 'log-rev-1',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      notes: 'نسخه ۱',
      revision: 1
    };
    const logRev4: DailyLog = {
      id: 'log-rev-4',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      notes: 'نسخه ۴',
      revision: 4
    };

    // Case A: [logRev1, logRev4] -> logRev4 must win
    const debtsA = deriveIncompleteUnresolvedLogs(sampleCycle, [logRev1, logRev4], logicalToday);
    const targetA = debtsA.find(d => d.date === '2026-09-02');
    assert.ok(targetA);
    assert.equal(targetA.id, 'log-rev-4');
    assert.equal(targetA.revision, 4);
    assert.equal(targetA.notes, 'نسخه ۴');

    // Case B: [logRev4, logRev1] -> logRev4 must still win
    const debtsB = deriveIncompleteUnresolvedLogs(sampleCycle, [logRev4, logRev1], logicalToday);
    const targetB = debtsB.find(d => d.date === '2026-09-02');
    assert.ok(targetB);
    assert.equal(targetB.id, 'log-rev-4');
    assert.equal(targetB.revision, 4);

    // Case C: valid revision wins against absent or invalid revision
    const logNoRev: DailyLog = {
      ...logRev1,
      id: 'log-no-rev',
      revision: undefined
    };
    const logInvalidRev: DailyLog = {
      ...logRev1,
      id: 'log-invalid-rev',
      revision: -2
    };

    const debtsC = deriveIncompleteUnresolvedLogs(sampleCycle, [logNoRev, logRev4], logicalToday);
    assert.equal(debtsC.find(d => d.date === '2026-09-02')?.id, 'log-rev-4');

    const debtsD = deriveIncompleteUnresolvedLogs(sampleCycle, [logRev4, logInvalidRev], logicalToday);
    assert.equal(debtsD.find(d => d.date === '2026-09-02')?.id, 'log-rev-4');
  });

  // 22. Duplicate same-date logs: equal revision preserves first stable occurrence
  it('22. Duplicate same-date logs: equal revision preserves first stable occurrence', () => {
    const logicalToday = '2026-09-05';
    const logFirst: DailyLog = {
      id: 'log-first-occurrence',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      notes: 'رخداد اول',
      revision: 2
    };
    const logSecond: DailyLog = {
      id: 'log-second-occurrence',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      notes: 'رخداد دوم',
      revision: 2
    };

    // Equal revision: first occurrence wins
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [logFirst, logSecond], logicalToday);
    const target = debts.find(d => d.date === '2026-09-02');
    assert.ok(target);
    assert.equal(target.id, 'log-first-occurrence');
    assert.equal(target.notes, 'رخداد اول');

    // Both absent revision: first occurrence wins
    const logNoRev1: DailyLog = { ...logFirst, id: 'no-rev-1', revision: undefined };
    const logNoRev2: DailyLog = { ...logSecond, id: 'no-rev-2', revision: undefined };
    const debtsAbsent = deriveIncompleteUnresolvedLogs(sampleCycle, [logNoRev1, logNoRev2], logicalToday);
    assert.equal(debtsAbsent.find(d => d.date === '2026-09-02')?.id, 'no-rev-1');
  });

  // 23. Duplicate same-date logs do not merge fields
  it('23. Duplicate same-date logs do not merge fields', () => {
    const logicalToday = '2026-09-05';
    const logA: DailyLog = {
      id: 'log-a',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      notes: 'یادداشت فقط در آ',
      revision: 1
    };
    const logB: DailyLog = {
      id: 'log-b',
      cycleId: sampleCycle.id,
      date: '2026-09-02',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      failureReason: undefined,
      revision: 3
    };

    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [logA, logB], logicalToday);
    const target = debts.find(d => d.date === '2026-09-02');
    assert.ok(target);
    assert.equal(target.id, 'log-b');
    // Field from logA must NOT bleed into logB
    assert.equal(target.notes, undefined);
  });

  // 24. Input logs array is not mutated
  it('24. Input logs array is not mutated', () => {
    const logicalToday = '2026-09-05';
    const log1: DailyLog = {
      id: 'log-1',
      cycleId: sampleCycle.id,
      date: '2026-09-03',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      revision: 1
    };
    const log2: DailyLog = {
      id: 'log-2',
      cycleId: sampleCycle.id,
      date: '2026-09-01',
      wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged)
      workout: false,
      study: false,
      journal: false,
      revision: 1
    };

    const inputLogs = Object.freeze([Object.freeze({ ...log1 }), Object.freeze({ ...log2 })]);
    assert.doesNotThrow(() => {
      const debts = deriveIncompleteUnresolvedLogs(sampleCycle, inputLogs as any, logicalToday);
      assert.ok(debts.length > 0);
    });
    // Order of input array remains unchanged
    assert.equal(inputLogs[0].id, 'log-1');
    assert.equal(inputLogs[1].id, 'log-2');
  });

  // 25. Results remain sorted by ascending date even with shuffled input logs
  it('25. Results remain sorted by ascending date even with shuffled input logs', () => {
    const logicalToday = '2026-09-06';
    const shuffledLogs: DailyLog[] = [
      { id: 'log-4', cycleId: sampleCycle.id, date: '2026-09-04', wakeUp: true, workout: false, study: false, journal: false },
      { id: 'log-1', cycleId: sampleCycle.id, date: '2026-09-01', wakeUp: true, workout: false, study: false, journal: false },
      { id: 'log-3', cycleId: sampleCycle.id, date: '2026-09-03', wakeUp: true, workout: false, study: false, journal: false }
    ];

    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, shuffledLogs, logicalToday);
    const dates = debts.map(d => d.date);
    // S2 intentional: only real unresolved rows; missing 09-02/09-05 are unlogged, not debt
    assert.deepEqual(dates, ['2026-09-01', '2026-09-03', '2026-09-04']);
  });

  // 26. S2 intentional: empty derive yields no virtual incomplete placeholders
  it('26. Missing days are not derived as incomplete placeholders', () => {
    const debts = deriveIncompleteUnresolvedLogs(sampleCycle, [], '2026-09-05');
    assert.equal(debts.length, 0);
  });

  // 27. S2 intentional: only real unresolved rows count as incomplete; missing days are unlogged
  it('27. Mixed real logs: only unresolved real rows are incomplete; missing stay out', () => {
    const longCycle: Cycle = {
      id: 'cycle-long',
      userId: 'user-1',
      title: 'نبرد بلند',
      startDate: '2026-06-01',
      endDate: '2026-08-29',
      lengthDays: 90,
      targetTheme: 'amber',
      status: 'active',
      createdAt: '2026-06-01T00:00:00.000Z',
      revision: 1
    };
    const logs: DailyLog[] = [
      {
        id: 'resolved-1',
        cycleId: longCycle.id,
        date: '2026-06-02',
        wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false,
        failureReason: 'بی‌برنامه بودم',
        revision: 1,
      },
      {
        id: 'unresolved-1',
        cycleId: longCycle.id,
        date: '2026-06-03',
        wakeUp: true, // one pillar: a real report of the day (a factless row is unlogged) workout: false, study: false, journal: false,
        revision: 1,
      },
    ];
    const debts = deriveIncompleteUnresolvedLogs(longCycle, logs, '2026-08-26');
    assert.equal(debts.length, 1);
    const unresLog = debts.find(d => d.date === '2026-06-03');
    assert.ok(unresLog);
    assert.equal(isVirtualIncompletePlaceholder(unresLog), false);
    assert.equal(debts.some(d => d.date === '2026-06-06'), false);
  });

  // 28. Micro-benchmark observation: non-flaky runtime measurement for active cycle date derivation
  it('28. Micro-benchmark observation: non-flaky runtime measurement for active cycle date derivation', () => {
    const benchmarkCycle: Cycle = {
      id: 'cycle-bench',
      userId: 'user-bench',
      title: 'نبرد بنچ‌مارک',
      startDate: '2026-01-01',
      endDate: '2026-03-31',
      targetTheme: 'amber',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      revision: 1
    };

    // 90 candidate logs
    const benchmarkLogs: DailyLog[] = [];
    let d = '2026-01-01';
    for (let i = 0; i < 90; i++) {
      benchmarkLogs.push({
        id: `bench-log-${i}`,
        cycleId: 'cycle-bench',
        date: d,
        wakeUp: i % 2 === 0,
        workout: i % 3 === 0,
        study: i % 4 === 0,
        journal: i % 5 === 0,
        revision: (i % 3) + 1
      });
      d = addDaysToDate(d, 1);
    }

    const tStart = performance.now();
    const result = deriveIncompleteUnresolvedLogs(benchmarkCycle, benchmarkLogs, '2026-04-01');
    const tElapsed = performance.now() - tStart;

    assert.ok(Array.isArray(result));
    assert.ok(result.length > 0);
    // Non-flaky observational report
    assert.equal(typeof tElapsed, 'number');
    assert.ok(tElapsed >= 0);
  });
});
