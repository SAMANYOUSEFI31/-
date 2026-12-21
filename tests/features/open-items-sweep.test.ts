/**
 * Small open items left after M4 (owner: «کارهای باقی‌مانده را بکن», 2026-12-13).
 * Each block pins one definite fix so it cannot regress.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findLiveCycleOtherThan } from '../../shared/engine/cycleEnd.js';
import { goalEndDecisionLabelFa } from '../../shared/config/reviewStrategicTurnCopy.js';
import type { Cycle } from '../../shared/types.js';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

function cycle(partial: Partial<Cycle> & Pick<Cycle, 'id' | 'startDate' | 'endDate'>): Cycle {
  return {
    title: 'چرخه',
    targetTheme: 'معنا',
    inheritedStreak: 0,
    isArchived: false,
    reportRead: false,
    ...partial,
  };
}

describe('Archived-cycle banner does not offer «شروع چرخه» while another cycle is live', () => {
  const archived = cycle({ id: 'old', startDate: '2026-09-01', endDate: '2026-09-30', isArchived: true });
  const live = cycle({ id: 'live', startDate: '2026-12-01', endDate: '2026-12-30' });

  it('finds the live cycle other than the one being viewed', () => {
    assert.equal(findLiveCycleOtherThan([archived, live], 'old', '2026-12-13')?.id, 'live');
  });

  it('ignores archived, sample, ended and the viewed cycle itself', () => {
    const ended = cycle({ id: 'ended', startDate: '2026-10-01', endDate: '2026-10-30' });
    const sample = cycle({ id: 'cycle-1', startDate: '2026-12-01', endDate: '2026-12-30' });
    const otherArchived = cycle({ id: 'arch2', startDate: '2026-12-01', endDate: '2026-12-30', isArchived: true });
    assert.equal(findLiveCycleOtherThan([archived, ended, sample, otherArchived], 'old', '2026-12-13'), undefined);
    assert.equal(findLiveCycleOtherThan([live], 'live', '2026-12-13'), undefined);
  });

  it('banner switches to the live cycle instead of starting a new one', () => {
    const src = read('src/features/battlefield/BattlefieldView.tsx');
    assert.match(src, /findLiveCycleOtherThan\(cycles, currentCycle\?\.id, logicalToday\)/);
    assert.match(src, /!liveCycleElsewhere && onOpenCreateCycle/);
    assert.match(src, /onClick=\{\(\) => onSelectCycle\(liveCycleElsewhere\)\}/);
    const shell = read('src/app/AppTabShell.tsx');
    assert.match(shell, /cycles=\{cycles\}\s*\n\s*onSelectCycle=\{onSelectCycle\}\s*\n\s*onNavigateToHabitsGuide/);
  });
});

describe('Unused AI stubs are gone', () => {
  it('server registers no AI routes (coach/verdict/autopsy had no live client)', () => {
    assert.doesNotMatch(read('server/routes/index.ts'), /registerAiRoutes|\/api\/ai\//);
    assert.doesNotMatch(read('docs/current/api.md'), /\/api\/ai\/(coach|verdict|autopsy)/);
    assert.match(read('src/features/autopsy/AutopsyModal.tsx'), /getDeterministicAutopsy/);
  });
});

describe('Goals list typography and history', () => {
  it('counts are separated by «،», not «·» (a middle dot beside ۰ reads as another zero)', () => {
    for (const rel of ['src/features/goals/GoalsView.tsx', 'src/features/goals/GoalDetailView.tsx']) {
      const src = read(rel);
      assert.doesNotMatch(src, /toPersianDigits\([^)]*\)\}? ·/, `${rel} still puts «·» after a number`);
      assert.doesNotMatch(src, /· \$\{toPersianDigits/, `${rel} still puts «·» before a number`);
    }
  });

  it('«⋯» menu reserves the card end edge so it never covers the tick stamp', () => {
    const src = read('src/features/goals/GoalsTodayBlock.tsx');
    // ADR-039 list row: the row button, the pin star and the «⋯» menu are flex siblings, so the
    // menu takes its own space at the end edge and never overlaps the status mark.
    assert.match(src, /<ListRow[\s\S]*?<RowButton[\s\S]*?<OverflowMenu[\s\S]*?<\/ListRow>/);
    assert.doesNotMatch(src, /absolute/);
  });

  it('goal review history shows the pressed label and a Jalali date, never raw ids or ISO', () => {
    assert.equal(goalEndDecisionLabelFa('complete'), 'تمام شد');
    assert.equal(goalEndDecisionLabelFa('continue'), 'ادامه');
    assert.equal(goalEndDecisionLabelFa('adjust'), 'تنظیم مسیر');
    assert.equal(goalEndDecisionLabelFa('stop'), 'پایان');
    const src = read('src/features/goals/GoalDetailView.tsx');
    assert.match(src, /goalEndDecisionLabelFa\(r\.decision\)/);
    assert.doesNotMatch(src, /toPersianDigits\(r\.createdAt/);
  });
});

describe('Goals page says the new concept once (page-architecture §4.3)', () => {
  it('the «بدون امتیاز خانه» line lives only in the empty state', () => {
    const src = read('src/features/goals/GoalsView.tsx');
    assert.equal(src.split('تعهدهای دوره‌ای جدا از خانهٔ چرخه').length - 1, 1);
    const emptyAt = src.indexOf('id="goals-state-empty"');
    assert.ok(emptyAt > 0 && src.indexOf('تعهدهای دوره‌ای') > emptyAt);
  });
});

describe('«فعلاً نه» has one meaning (owner decision 9)', () => {
  it('only the cycle-end review uses «فعلاً نه»; card dismissals say «بعداً»', () => {
    for (const rel of ['src/features/autopsy/AutopsyModal.tsx', 'src/features/autopsy/MissedDayReviewCard.tsx']) {
      const src = read(rel);
      assert.equal(src.includes('فعلاً نه'), false, `${rel} still says «فعلاً نه»`);
      assert.ok(src.includes('بعداً'));
    }
    assert.match(read('shared/config/reviewStrategicTurnCopy.ts'), /labelFa: 'فعلاً نه'/);
  });
});

describe('T9 (owner decision 15): no zero tiles before the first closed day', () => {
  it('overview shows one line while evaluatedDays is 0', () => {
    const src = read('src/features/dashboard/components/DashboardOverviewTab.tsx');
    assert.match(src, /metrics\.evaluatedDays === 0 \?/);
    assert.match(src, /هنوز روزی بسته نشده/);
  });
});

describe('T2 (owner decision 10): goal step 2 leads with existing habits, bank collapsed', () => {
  it('bank starts collapsed and existing habits come before it', () => {
    const src = read('src/features/goals/CreateGoalFlow.tsx');
    assert.match(src, /useState\(false\);/);
    assert.match(src, /setShowBank\(false\);/);
    assert.ok(src.indexOf('<ExistingHabitsPicker') < src.indexOf('<HabitBankPicker'));
  });
});

describe('Due queue (macro §3.5): step 1 is yesterday only, weekly has no backlog', () => {
  it('onlyYesterday keeps the day before logical today and nothing older', async () => {
    const { onlyYesterday } = await import('../../src/features/battlefield/dueQueue.js');
    const days = [{ date: '2026-12-13' }, { date: '2026-12-19' }, { date: '2026-12-20' }];
    assert.deepEqual(onlyYesterday(days, '2026-12-21').map((d) => d.date), ['2026-12-20']);
    assert.deepEqual(onlyYesterday(days.slice(0, 2), '2026-12-21'), []);
  });

  it('Battlefield feeds both missed-day lists through onlyYesterday', () => {
    const src = read('src/features/battlefield/BattlefieldView.tsx');
    assert.match(src, /onlyYesterday\(deriveIncompleteUnresolvedLogs\(/);
    assert.match(src, /onlyYesterday\(deriveUnloggedDays\(/);
  });
});

describe('Account before real data (owner-decisions row 17)', () => {
  it('resolveAccountGate: signed out shows sign-in, signed in shows the form, no request shows nothing', async () => {
    const { resolveAccountGate } = await import('../../shared/engine/firstRun.js');
    assert.deepEqual(resolveAccountGate({ requested: false, signedIn: false }), { showAuth: false, showForm: false });
    assert.deepEqual(resolveAccountGate({ requested: true, signedIn: false }), { showAuth: true, showForm: false });
    assert.deepEqual(resolveAccountGate({ requested: true, signedIn: true }), { showAuth: false, showForm: true });
  });

  it('App gates the create-cycle form on an account and keeps the request across sign-in', () => {
    const app = read('src/App.tsx');
    assert.ok(app.includes('isCreateCycleModalOpen={createCycleGate.showForm}'));
    assert.ok(read('src/app/useAppModalWiring.ts').includes('resolveAccountGate({ requested: isCreateCycleModalOpen, signedIn: isSignedIn })'));
    assert.ok(app.includes('isAuthModalOpen={isAuthModalOpen || createCycleGate.showAuth}'));
  });

  it('«افزودن هدف» signed out opens sign-in instead of the form', () => {
    const view = read('src/features/goals/GoalsView.tsx');
    assert.match(view, /if \(!isSignedIn && onRequireAccount\)/);
    const shell = read('src/app/AppTabShell.tsx');
    assert.ok(shell.includes('onRequireAccount={onOpenAuthModal}'));
  });

  it('there is no separate guest data store', () => {
    assert.equal(fs.existsSync(path.join(process.cwd(), 'src/sync/guestDomainStore.ts')), false);
  });
});
