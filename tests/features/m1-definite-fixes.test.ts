/**
 * M1 — definite fixes from the macro audit (docs/design/macro-architecture.md §7 basket 1, ADR-023).
 * Each block pins one class of defect so it cannot silently return.
 */
import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import { readAppShellSource } from '../contracts/appShellSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeCycleMetrics, resolveInheritedStreakForNewCycle } from '../../shared/engine/bushidoCalculations.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import { goalSummary } from '../../shared/engine/goalsEngine.js';
import {
  isSampleCycle,
  clearSampleRecords,
} from '../../shared/engine/sampleData.js';
import { resolveDueLayer } from '../../src/features/battlefield/dueQueue.js';
import type { Cycle, SystemSettings } from '../../shared/types.js';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

const realCycle = (over: Partial<Cycle> = {}): Cycle => ({
  id: 'cycle-real-1',
  title: 'فصل ۱۰ من',
  startDate: '2026-12-10',
  endDate: '2027-03-09',
  lengthDays: 90,
  targetTheme: 'سلامت بدن و ذهن',
  inheritedStreak: 0,
  rules: [],
  isArchived: false,
  reportRead: false,
  ...over,
});

describe('M1-1 day in progress is not a failure (ADR-023 §1)', () => {
  it('goalSummary does not count today without a checkin as expected/unlogged', () => {
    const goal = { startDate: '2026-12-10', endDate: '2027-01-08' };
    const habits = [{ id: 'h1', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }];
    const counts = goalSummary(goal, habits as any, [], '2026-12-10');
    assert.equal(counts.unlogged, 0);
    assert.equal(counts.expected, 0);
  });

  it('goalSummary still counts today once the user logged it', () => {
    const goal = { startDate: '2026-12-10', endDate: '2027-01-08' };
    const habits = [{ id: 'h1', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }];
    const checkins = [{ goalHabitId: 'h1', date: '2026-12-10', state: 'done' }];
    const counts = goalSummary(goal, habits as any, checkins as any, '2026-12-10');
    assert.equal(counts.done, 1);
    assert.equal(counts.expected, 1);
  });

  it('goalSummary keeps closed past days as unlogged', () => {
    const goal = { startDate: '2026-12-09', endDate: '2027-01-08' };
    const habits = [{ id: 'h1', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }];
    const counts = goalSummary(goal, habits as any, [], '2026-12-10');
    assert.equal(counts.unlogged, 1);
  });

  it('today autopsy card only appears for today when a review already exists', () => {
    const src = readBattlefieldSource();
    // M4 (ADR-027 §2) adds `!isDemoCyclePreview` — the sample shows no failure layer either.
    // Owner wave 2026-12-15 item 5: no cycle-day review outside the cycle's range either.
    assert.match(src, /!computed\.isStandard && computed\.l1Truth !== 'unlogged' && !isFuture && !isDemoCyclePreview && !isBeforeCycleStart && !isAfterCycleEnd && \(!isToday \|\| computed\.statusType === 'reviewed'\)/);
  });

  it('NextMove is bound to the missed-day queue step, not to any non-standard today', () => {
    const src = readBattlefieldSource();
    assert.doesNotMatch(src, /!computed\.isStandard && isToday && !isFuture && !isCycleArchived \? \(\s*<NextMoveCard/);
    assert.match(src, /isMissedDayLayer\(dueLayer\)[\s\S]{0,200}<NextMoveCard/);
    const card = read('src/features/return-path/NextMoveCard.tsx');
    assert.doesNotMatch(card, /اگر امروز استاندارد کامل نشد/);
  });
});

describe('M1-2 one due layer, never on sample data (ADR-023 §2–3)', () => {
  const base = {
    isToday: true,
    isSample: false,
    hasMissedIncomplete: false,
    hasMissedUnlogged: false,
    hasWeeklyDue: false,
    hasGoalEndDue: false,
  };

  it('returns nothing on sample data even if everything is due', () => {
    assert.equal(
      resolveDueLayer({ ...base, isSample: true, hasMissedIncomplete: true, hasWeeklyDue: true, hasGoalEndDue: true }),
      null
    );
  });

  it('returns nothing when not viewing today', () => {
    assert.equal(resolveDueLayer({ ...base, isToday: false, hasWeeklyDue: true }), null);
  });

  it('keeps the fixed priority: incomplete → unlogged → goal end → weekly', () => {
    assert.equal(resolveDueLayer({ ...base, hasMissedIncomplete: true, hasMissedUnlogged: true }), 'missed_incomplete');
    assert.equal(resolveDueLayer({ ...base, hasMissedUnlogged: true, hasWeeklyDue: true, hasGoalEndDue: true }), 'missed_unlogged');
    assert.equal(resolveDueLayer({ ...base, hasWeeklyDue: true, hasGoalEndDue: true }), 'goal_end');
    assert.equal(resolveDueLayer({ ...base, hasWeeklyDue: true }), 'weekly');
  });
});

describe('M1-3 sample data never leaks into a real user record (ADR-023 §3)', () => {
  it('detects the client and server sample cycles structurally', () => {
    assert.equal(isSampleCycle({ id: 'cycle-1', title: 'x' }), true);
    assert.equal(isSampleCycle({ id: 'sample-cycle-user-1', title: 'فصل ۱ (نمونه) — پایه‌گذاری انضباط روزانه' }), true);
    // Phase 2A: the title is user text and never decides — only the reserved id does.
    assert.equal(isSampleCycle({ id: 'cycle-1765-12', title: 'فصل ۱ (نمونه) — پایه‌گذاری انضباط روزانه' }), false);
  });

  it('does not mistake a real cycle titled «فصل ۱۰» or «فونداسیون» for sample', () => {
    assert.equal(isSampleCycle({ id: 'cycle-99', title: 'فصل ۱۰ من' }), false);
    assert.equal(isSampleCycle({ id: 'cycle-98', title: 'فونداسیون بدن' }), false);
  });

  it('a new real cycle inherits no streak from the sample cycle', () => {
    const metrics = { pureStreak: 5, globalLiveStreak: 5 };
    assert.equal(resolveInheritedStreakForNewCycle(metrics, { id: 'cycle-1', title: 'نمونه' }), 0);
    assert.equal(resolveInheritedStreakForNewCycle(metrics, realCycle()), 5);
  });

  it('clears all-time records seeded by the sample', () => {
    const seeded = {
      id: 'system-main',
      platformName: 'x',
      centralEngineName: 'y',
      allTimeMaxStreak: 18,
      allTimeMaxMasteryDays: 9,
      allTimeMaxStandardDays: 22,
      nightOwlCutoffHour: 4,
    } as SystemSettings;
    const cleared = clearSampleRecords(seeded);
    assert.equal(cleared.allTimeMaxStreak, 0);
    assert.equal(cleared.allTimeMaxMasteryDays, 0);
    assert.equal(cleared.allTimeMaxStandardDays, 0);
    assert.equal(cleared.nightOwlCutoffHour, 4);
  });

  it('every sample check goes through isSampleCycle (no title heuristics left)', () => {
    for (const [rel, src] of [
      ['battlefield', readBattlefieldSource()],
      ['dashboard', read('src/features/dashboard/CycleDashboardView.tsx')],
      ['app shell', readAppShellSource()],
    ]) {
      assert.doesNotMatch(src, /title\.includes\('فصل ۱'\)/, rel);
      assert.doesNotMatch(src, /title\.includes\('فونداسیون'\)/, rel);
    }
  });
});

describe('M1-4 no data, no verdict (ADR-023 §5)', () => {
  it('a cycle with zero closed days gets no praise and reports no evaluated days', () => {
    const cycle = realCycle();
    const m = computeCycleMetrics(cycle, [], [cycle], '2026-12-10', NO_GOAL_FOCUS);
    assert.equal(m.evaluatedDays, 0);
    assert.doesNotMatch(m.coachMessage, /انضباط آهنین/);
  });

  it('success rate shows no number when nothing is logged', () => {
    const src = read('src/features/dashboard/CycleDashboardView.tsx');
    assert.doesNotMatch(src, /standardDaysCount \/ metrics\.logsCount/);
    assert.match(src, /rate == null \? 'هنوز روزی بسته نشده'/);
  });
});

describe('M1-5 buttons and labels keep their promise', () => {
  it('cycle meaning is never labelled «هدف»', () => {
    assert.doesNotMatch(read('src/features/dashboard/CycleDashboardView.tsx'), /هدف این فصل/);
  });

  it('VIP copy claims only what the plan grants', () => {
    const src = read('src/features/profile/components/ProfileAccountSection.tsx');
    assert.doesNotMatch(src, /فصل‌های نامحدود/);
    assert.doesNotMatch(src, /تحلیل‌های سنسی/);
  });

  it('weekly review range is shown in Jalali', () => {
    const src = read('src/features/reviews/WeeklyReviewCard.tsx');
    assert.doesNotMatch(src, /toPersianDigits\(periodStart\)/);
    assert.match(src, /formatPersianDate\(periodStart/);
  });

  it('notes badge says «ذخیره شد» only when there is a note', () => {
    const src = readBattlefieldSource();
    // An empty note never claims «ذخیره شد»: the saved branch sits behind notesValue.
    assert.match(src, /!isSaved\s*\?\s*'در حال ذخیره…'\s*:\s*notesValue\s*\?\s*\(isPendingSync/);
    assert.match(src, /:\s*'اختیاری'\}/);
  });
});
