import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { 
  computeDailyProperties, 
  computeCycleMetrics, 
  createEmptyCycleMetrics,
  resolveInheritedStreakForNewCycle
} from '../../src/engine/bushidoCalculations.js';
import { DailyLog, Cycle } from '../../src/types.js';

describe('Bushido Discipline Engine - Pure Functions', () => {
  const logicalToday = '2026-09-01';

  describe('Daily Score & Status Calculations', () => {
    it('calculates 8/10 for standard day (5/5 habits) without special mission', () => {
      const log: DailyLog = {
        id: 'log-1',
        cycleId: 'cycle-1',
        date: '2026-09-01',
        createdAt: new Date().toISOString(),
        wakeUp: true,
        workout: true,
        study: true,
        journal: true,
        hardTask: true,
        specialMission: false
      };

      const result = computeDailyProperties(log, [log], logicalToday);
      assert.equal(result.habitsCount, 5);
      assert.equal(result.isStandard, true);
      assert.equal(result.score, 8); // 5 habits + 3 standard bonus = 8
      assert.equal(result.statusType, 'standard');
    });

    it('calculates 10/10 mastery for standard day (5/5 habits) with special mission', () => {
      const log: DailyLog = {
        id: 'log-1',
        cycleId: 'cycle-1',
        date: '2026-09-01',
        createdAt: new Date().toISOString(),
        wakeUp: true,
        workout: true,
        study: true,
        journal: true,
        hardTask: true,
        specialMission: true
      };

      const result = computeDailyProperties(log, [log], logicalToday);
      assert.equal(result.habitsCount, 5);
      assert.equal(result.isStandard, true);
      assert.equal(result.score, 10); // 5 habits + 3 bonus + 2 mission = 10
      assert.equal(result.statusType, 'standard');
    });

    it('calculates partial score correctly for incomplete days', () => {
      const log: DailyLog = {
        id: 'log-2',
        cycleId: 'cycle-1',
        date: '2026-09-01',
        createdAt: new Date().toISOString(),
        wakeUp: true,
        workout: true,
        study: true,
        journal: false,
        hardTask: false,
        specialMission: false
      };

      const result = computeDailyProperties(log, [log], logicalToday);
      assert.equal(result.habitsCount, 3);
      assert.equal(result.isStandard, false);
      assert.equal(result.score, 3);
      assert.equal(result.statusType, 'burned_unresolved');
    });

    it('treats personal reasons as normal autopsy-resolved days (no freeze pass-through)', () => {
      const log: DailyLog = {
        id: 'log-3',
        cycleId: 'cycle-1',
        date: '2026-08-30',
        createdAt: new Date().toISOString(),
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
        hardTask: false,
        specialMission: false,
        failureReason: 'دلایل شخصی',
        failureTime: 'وسط روز'
      };

      const result = computeDailyProperties(log, [log], logicalToday);
      assert.equal(result.statusType, 'burned_resolved');
      assert.equal(result.needsAutopsy, false);
    });

    it('allows optional failure reason — countermeasure alone can close autopsy debt', () => {
      const log: DailyLog = {
        id: 'log-3b',
        cycleId: 'cycle-1',
        date: '2026-08-30',
        createdAt: new Date().toISOString(),
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
        hardTask: false,
        specialMission: false,
        countermeasure: 'فردا فقط یک پایه غیرقابل‌حذف را اول صبح ببند'
      };

      const result = computeDailyProperties(log, [log], logicalToday);
      assert.equal(result.statusType, 'burned_resolved');
      assert.equal(result.needsAutopsy, false);
    });

    it('marks past incomplete day with missing autopsy as burned_unresolved and needsAutopsy', () => {
      const log: DailyLog = {
        id: 'log-4',
        cycleId: 'cycle-1',
        date: '2026-08-30',
        createdAt: new Date().toISOString(),
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
        hardTask: false,
        specialMission: false
      };

      const result = computeDailyProperties(log, [log], logicalToday);
      assert.equal(result.statusType, 'burned_unresolved');
      assert.equal(result.needsAutopsy, true);
    });

    it('marks past incomplete day with completed autopsy as burned_resolved', () => {
      const log: DailyLog = {
        id: 'log-5',
        cycleId: 'cycle-1',
        date: '2026-08-30',
        createdAt: new Date().toISOString(),
        wakeUp: true,
        workout: false,
        study: false,
        journal: false,
        hardTask: false,
        specialMission: false,
        failureReason: 'وقتم رو به خوبی مدیریت نکردم',
        failureTime: 'آخر روز',
        countermeasure: 'قانون ۳۰ دقیقه اول'
      };

      const result = computeDailyProperties(log, [log], logicalToday);
      assert.equal(result.statusType, 'burned_resolved');
      assert.equal(result.needsAutopsy, false);
    });
  });

  describe('Cycle Metrics & Pure Streak Calculation', () => {
    const cycle: Cycle = {
      id: 'cycle-test-1',
      title: 'چرخه آزمایشی ۹۰ روزه',
      startDate: '2026-08-01',
      endDate: '2026-10-29',
      targetTheme: 'تسلط بر تنظیم خواب',
      inheritedStreak: 5,
      rules: ['ساعت ۵:۳۰ صبح'],
      isArchived: false,
      reportRead: false
    };

    it('handles empty cycle gracefully', () => {
      const empty = createEmptyCycleMetrics();
      assert.equal(empty.status, 'active');
      assert.equal(empty.totalScore, 0);
      assert.equal(empty.pureStreak, 0);
    });

    it('accurately calculates continuous Pure Streak through consecutive standard days', () => {
      const logs: DailyLog[] = [
        {
          id: 'l-1',
          cycleId: cycle.id,
          date: '2026-08-28',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        },
        {
          id: 'l-2',
          cycleId: cycle.id,
          date: '2026-08-29',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: true
        },
        {
          id: 'l-3',
          cycleId: cycle.id,
          date: '2026-08-30',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        }
      ];

      const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-08-30');
      assert.equal(metrics.pureStreak, 3);
      assert.equal(metrics.maxPureStreak, 3);
      assert.equal(metrics.globalLiveStreak, 8); // 5 inherited + 3 current
    });

    it('resets Pure Streak when a non-standard day interrupts (including personal reasons)', () => {
      const logs: DailyLog[] = [
        {
          id: 'l-1',
          cycleId: cycle.id,
          date: '2026-08-28',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        },
        {
          id: 'l-2',
          cycleId: cycle.id,
          date: '2026-08-29',
          createdAt: '',
          wakeUp: false, workout: false, study: false, journal: false, hardTask: false, specialMission: false,
          failureReason: 'دلایل شخصی'
        },
        {
          id: 'l-3',
          cycleId: cycle.id,
          date: '2026-08-30',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        }
      ];

      const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-08-30');
      assert.equal(metrics.pureStreak, 1); // miss on 08-29 resets; only today counts
      assert.equal(metrics.maxPureStreak, 1);
    });

    it('resets Pure Streak to 0 on burned past day', () => {
      const logs: DailyLog[] = [
        {
          id: 'l-1',
          cycleId: cycle.id,
          date: '2026-08-28',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        },
        {
          id: 'l-2',
          cycleId: cycle.id,
          date: '2026-08-29',
          createdAt: '',
          wakeUp: false, workout: false, study: false, journal: false, hardTask: false, specialMission: false,
          failureReason: 'تنبل بودم'
        },
        {
          id: 'l-3',
          cycleId: cycle.id,
          date: '2026-08-30',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        }
      ];

      const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-08-30');
      assert.equal(metrics.pureStreak, 1); // Streak reset on 08-29, restart from 08-30
      assert.equal(metrics.maxPureStreak, 1);
    });

    it('correctly calculates discipline score and phantom denominator', () => {
      const logs: DailyLog[] = [
        {
          id: 'l-1',
          cycleId: cycle.id,
          date: '2026-08-01',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        }
      ];

      const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-08-01');
      assert.ok(metrics.disciplineScore > 0);
      assert.ok(metrics.disciplinePercentage >= 0 && metrics.disciplinePercentage <= 100);
    });

    it('hands off globalLiveStreak to the next cycle, not cycle-local pureStreak alone', () => {
      const logs: DailyLog[] = [
        {
          id: 'l-1',
          cycleId: cycle.id,
          date: '2026-08-28',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        },
        {
          id: 'l-2',
          cycleId: cycle.id,
          date: '2026-08-29',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        },
        {
          id: 'l-3',
          cycleId: cycle.id,
          date: '2026-08-30',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        }
      ];

      const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-08-30');
      assert.equal(metrics.pureStreak, 3);
      assert.equal(metrics.inheritedStreak, 5);
      assert.equal(metrics.globalLiveStreak, 8);
      // Bug regression: create-cycle used to pass pureStreak (3) and drop prior inheritance (5).
      assert.equal(resolveInheritedStreakForNewCycle(metrics), 8);
    });

    it('hands off 0 when pure streak is broken even if prior inheritance remains in globalLiveStreak math', () => {
      const logs: DailyLog[] = [
        {
          id: 'l-1',
          cycleId: cycle.id,
          date: '2026-08-28',
          createdAt: '',
          wakeUp: true, workout: true, study: true, journal: true, hardTask: true, specialMission: false
        },
        {
          id: 'l-2',
          cycleId: cycle.id,
          date: '2026-08-29',
          createdAt: '',
          wakeUp: false, workout: false, study: false, journal: false, hardTask: false, specialMission: false,
          failureReason: 'بی‌برنامه بودم'
        }
      ];

      const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-08-29');
      assert.equal(metrics.pureStreak, 0);
      // inherited + 0 pure still yields a positive globalLiveStreak display floor;
      // handoff must NOT re-inflate a broken streak into the next cycle.
      assert.equal(metrics.globalLiveStreak, 5);
      assert.equal(resolveInheritedStreakForNewCycle(metrics), 0);
      assert.equal(resolveInheritedStreakForNewCycle(null), 0);
      assert.equal(resolveInheritedStreakForNewCycle(undefined), 0);
    });
  });

  describe('New-cycle streak handoff wiring', () => {
    it('App.tsx and BushidoContext use resolveInheritedStreakForNewCycle', () => {
      const root = process.cwd();
      const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
      const ctx = fs.readFileSync(path.join(root, 'src/context/BushidoContext.tsx'), 'utf8');
      assert.match(app, /resolveInheritedStreakForNewCycle\(cycleMetrics\)/);
      assert.match(ctx, /resolveInheritedStreakForNewCycle\(cycleMetrics\)/);
      assert.doesNotMatch(app, /inheritedStreak:\s*cycleMetrics\?\.pureStreak/);
      assert.doesNotMatch(ctx, /inheritedStreak:\s*cycleMetrics\?\.pureStreak/);
    });
  });

  describe('Cycle overlap status ignores archived peers', () => {
    const active: Cycle = {
      id: 'cycle-active',
      title: 'چرخه فعال',
      startDate: '2026-09-01',
      endDate: '2026-11-29',
      targetTheme: 'تمرکز',
      inheritedStreak: 0,
      isArchived: false,
      reportRead: false
    };

    it('does not mark overlap_error when the only overlapping peer is archived', () => {
      const archivedPeer: Cycle = {
        id: 'cycle-archived',
        title: 'چرخه بایگانی‌شده',
        startDate: '2026-09-15',
        endDate: '2026-12-13',
        targetTheme: 'قدیمی',
        inheritedStreak: 0,
        isArchived: true,
        reportRead: true
      };

      const metrics = computeCycleMetrics(active, [], [active, archivedPeer], '2026-09-10');
      assert.equal(metrics.status, 'active');
      assert.notEqual(metrics.status, 'overlap_error');
      assert.notEqual(metrics.disciplineLevel, 'خطای ساختار');
    });

    it('still marks overlap_error when overlapping another non-archived cycle', () => {
      const otherActive: Cycle = {
        id: 'cycle-other-active',
        title: 'چرخه فعال دوم',
        startDate: '2026-09-15',
        endDate: '2026-12-13',
        targetTheme: 'موازی',
        inheritedStreak: 0,
        isArchived: false,
        reportRead: false
      };

      const metrics = computeCycleMetrics(active, [], [active, otherActive], '2026-09-10');
      assert.equal(metrics.status, 'overlap_error');
      assert.equal(metrics.statusLabelFa, 'تداخل تقویمی چرخه');
      assert.equal(metrics.disciplineLevel, 'خطای ساختار');
    });
  });

  describe('Closed-day metrics exclude in-progress today', () => {
    const cycle: Cycle = {
      id: 'cycle-today-metrics',
      title: 'چرخه متریک روز جاری',
      startDate: '2026-09-01',
      endDate: '2026-11-29',
      targetTheme: 'تمرکز',
      inheritedStreak: 0,
      isArchived: false,
      reportRead: false
    };

    it('does not count empty logical-today as inactive or unresolved debt', () => {
      // No logs: synthesis creates empty virtual days through today (2026-09-03).
      const metrics = computeCycleMetrics(cycle, [], [cycle], '2026-09-03');
      // Past: 09-01, 09-02 → unlogged/inactive; S2: not unresolved debt
      assert.equal(metrics.unresolvedDebtCount, 0);
      assert.equal(metrics.unloggedDaysCount, 2);
      assert.equal(metrics.inactiveDaysCount, 2);
      assert.equal(metrics.resolvedDebtCount, 0);
      assert.equal(metrics.incompleteDaysCount, 0);
      // Today (09-03) must not bump inactive/resolved/incomplete ledgers
      assert.ok(metrics.inactiveDaysCount < 3);
    });

    it('does not count same-day autopsy as resolved debt while the day is still open', () => {
      const logs: DailyLog[] = [
        {
          id: 'past-burn',
          cycleId: cycle.id,
          date: '2026-09-01',
          createdAt: '',
          wakeUp: false, workout: false, study: false, journal: false, hardTask: false, specialMission: false,
          failureReason: 'بی‌برنامه بودم'
        },
        {
          id: 'today-partial-with-autopsy',
          cycleId: cycle.id,
          date: '2026-09-03',
          createdAt: '',
          wakeUp: true, workout: false, study: false, journal: false, hardTask: false, specialMission: false,
          failureReason: 'وقتم رو مدیریت نکردم'
        }
      ];

      const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-09-03');
      // Past: 09-01 resolved (H=0) + virtual 09-02 unlogged (not debt). Today excluded.
      assert.equal(metrics.resolvedDebtCount, 1);
      assert.equal(metrics.unresolvedDebtCount, 0);
      assert.equal(metrics.unloggedDaysCount, 1);
      assert.equal(metrics.inactiveDaysCount, 2);
      // Today has habits>0 burned_resolved in statusType but must not enter resolved/incomplete ledgers yet
      assert.equal(metrics.incompleteDaysCount, 0);
      assert.ok(metrics.resolvedDebtCount < 2);
    });

    it('counts past incomplete days once they are behind logical today', () => {
      const logs: DailyLog[] = [
        {
          id: 'past-incomplete',
          cycleId: cycle.id,
          date: '2026-09-01',
          createdAt: '',
          wakeUp: true, workout: true, study: false, journal: false, hardTask: false, specialMission: false
        }
      ];

      const metrics = computeCycleMetrics(cycle, logs, [cycle], '2026-09-02');
      assert.equal(metrics.incompleteDaysCount, 1);
      assert.equal(metrics.unresolvedDebtCount, 1);
    });
  });

  describe('Debt behavior lock relic removed', () => {
    it('does not expose isLockedDueToPastDebt on DailyComputed even with past open debt', () => {
      const todayLog: DailyLog = {
        id: 'today',
        cycleId: 'c1',
        date: '2026-09-05',
        createdAt: '',
        wakeUp: false, workout: false, study: false, journal: false, hardTask: false, specialMission: false
      };
      const pastOpen: DailyLog = {
        id: 'past',
        cycleId: 'c1',
        date: '2026-09-03',
        createdAt: '',
        wakeUp: false, workout: false, study: false, journal: false, hardTask: false, specialMission: false
      };

      const computed = computeDailyProperties(
        todayLog,
        [pastOpen, todayLog],
        '2026-09-05',
        '2026-09-01'
      );

      assert.equal(computed.needsAutopsy, false);
      assert.equal('isLockedDueToPastDebt' in computed, false);
      // Today remains a normal in-progress burned_unresolved day — not locked.
      assert.equal(computed.statusType, 'burned_unresolved');
    });

    it('engine and types no longer declare isLockedDueToPastDebt', () => {
      const root = process.cwd();
      const engine = fs.readFileSync(path.join(root, 'src/engine/bushidoCalculations.ts'), 'utf8');
      const types = fs.readFileSync(path.join(root, 'src/types.ts'), 'utf8');
      assert.doesNotMatch(engine, /isLockedDueToPastDebt/);
      assert.doesNotMatch(types, /isLockedDueToPastDebt/);
    });
  });
});



