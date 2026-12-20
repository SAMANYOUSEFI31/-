/**
 * Archives content vs locked IA §۴.۵ (owner ذ۱ ج).
 * Past truth and the cycle-end record. Today's habit ticks are not on this page.
 * Create-cycle is a quiet foot action, not a control in the day list.
 * Day status is a labeled word. Court grades stay out until BA-28 item 1 is decided.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Cycle, DailyLog } from '../../shared/types.js';
import { NO_DAY_GOAL_FOCUS, NO_GOAL_FOCUS, type GoalFocusLookup } from '../../shared/engine/dayFocus.js';
import {
  buildArchiveLedger,
  countArchiveLedger,
  filterArchiveRows,
  queryAsksForToday,
} from '../../src/features/archives/archiveLedger.js';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const cycle: Cycle = {
  id: 'c1',
  title: 'چرخه',
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  targetTheme: 'معنا',
};

function log(date: string, habits: Partial<DailyLog> = {}): DailyLog {
  return {
    id: `log-${date}`,
    cycleId: 'c1',
    date,
    wakeUp: false,
    workout: false,
    study: false,
    journal: false,
    ...habits,
  };
}

const full = {
  wakeUp: true,
  workout: true,
  study: true,
  journal: true,
};

describe('Archive ledger (IA §۴.۵)', () => {
  const logs = [
    log('2026-12-05', { ...full }),
    log('2026-12-04', { ...full }),
    log('2026-12-03', full),
    log('2026-12-02', { wakeUp: true, failureReason: 'دلایل شخصی', autopsyNotes: 'فردا زودتر' }),
  ];

  const missionDone: GoalFocusLookup = (date) =>
    date === '2026-12-04' || date === '2026-12-05'
      ? { dueGoalHabitIds: ['gh-1'], doneGoalHabitIds: new Set(['gh-1']) }
      : NO_DAY_GOAL_FOCUS;

  it('omits today and labels past days, including a missing day as ثبت‌نشده', () => {
    const rows = buildArchiveLedger(cycle, logs, '2026-12-05', missionDone);
    assert.deepEqual(
      rows.map((row) => [row.date, row.kind, row.label]),
      [
        ['2026-12-04', 'mastery', 'روز پیشرو'],
        ['2026-12-03', 'standard', 'روز استاندارد'],
        ['2026-12-02', 'reviewed', 'مرورشده'],
        ['2026-12-01', 'unlogged', 'ثبت‌نشده'],
      ]
    );
    assert.equal(rows.some((row) => row.date === '2026-12-05'), false);
  });

  it('does not call a day with no row ناقص', () => {
    const rows = buildArchiveLedger(cycle, [], '2026-12-03', NO_GOAL_FOCUS);
    assert.ok(rows.length > 0);
    assert.ok(rows.every((row) => row.kind === 'unlogged' && row.label === 'ثبت‌نشده'));
    assert.equal(countArchiveLedger(rows).incomplete, 0);
  });

  it('filters by the labeled kind and refuses a today query', () => {
    const rows = buildArchiveLedger(cycle, logs, '2026-12-05', missionDone);
    assert.equal(filterArchiveRows(rows, logs, 'mastery', '', cycle.startDate).length, 1);
    assert.equal(filterArchiveRows(rows, logs, 'unlogged', '', cycle.startDate)[0]?.date, '2026-12-01');
    assert.equal(queryAsksForToday('امروز'), true);
    assert.equal(filterArchiveRows(rows, logs, 'all', 'امروز', cycle.startDate).length, 0);
    assert.equal(filterArchiveRows(rows, logs, 'all', 'دلایل شخصی', cycle.startDate)[0]?.kind, 'reviewed');
  });

  it('has no past days on the first day of the cycle', () => {
    assert.deepEqual(buildArchiveLedger(cycle, logs, '2026-12-01', NO_GOAL_FOCUS), []);
  });
});

describe('Archive page IA content (owner ذ)', () => {
  it('is not a fifth primary tab, and More stays lit while it is open', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    assert.match(nav, /id: 'profile', label: 'بیشتر'/);
    assert.doesNotMatch(nav, /id: 'archives'/);
    assert.match(nav, /سوابق چرخه‌ها/);

    for (const rel of [
      'src/shared/components/layout/navbar/NavbarMobileNav.tsx',
      'src/shared/components/layout/navbar/NavbarNavRail.tsx',
    ]) {
      const src = read(rel);
      const dashboard = src.slice(src.indexOf("tabId === 'dashboard'"), src.indexOf("tabId === 'profile'"));
      const profile = src.slice(src.indexOf("tabId === 'profile'"), src.indexOf("tabId === 'goals'"));
      assert.doesNotMatch(dashboard, /archives|court|database/);
      assert.match(profile, /activeTab === 'archives'/);
      assert.match(profile, /activeTab === 'court'/);
    }
  });

  it('keeps the More entry and the command shortcut', () => {
    assert.match(read('src/features/profile/ProfileSettingsView.tsx'), /سوابق چرخه‌ها/);
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /همهٔ چرخه‌ها/);
  });

  it('does not put habit ticks or a busy create control in the day list', () => {
    const list = read('src/features/archives/components/ArchivesLogsPanel.tsx');
    const record = read('src/features/archives/components/ArchivesCycleEndPanel.tsx');
    const page = read('src/features/archives/ArchivesView.tsx');
    const ledger = read('src/features/archives/archiveLedger.ts');

    assert.doesNotMatch(list, /۵ پایه|wakeUp|focusGoalHabitId|soundFX|چرخهٔ تازه/);
    assert.doesNotMatch(record, /چرخهٔ تازه|onOpenNewCycle/);
    assert.match(page, /id="archives-new-cycle-btn"/);
    for (const label of ['روز استاندارد', 'روز پیشرو', 'روز ناقص', 'مرورشده', 'ثبت‌نشده']) {
      assert.match(ledger, new RegExp(label));
    }
    assert.match(record, /مرور پایان چرخه پس از تمام شدن دوره باز می‌شود/);
    assert.doesNotMatch(`${list}\n${record}\n${page}`, /دیوان|دادگاه|قرارگاه|صدور حکم/);
  });
});
