/**
 * Command room content vs locked IA (owner ذ).
 * The room owns the cycle: hero, progress, trinity, read-only map, matrix,
 * cycle settings, cycle-end review, and the archives shortcut.
 * It does not execute the day or repeat the battlefield due queue.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeCycleMetrics } from '../../shared/engine/bushidoCalculations.js';
import { NO_GOAL_FOCUS } from '../../shared/engine/dayFocus.js';
import type { Cycle, DailyLog } from '../../shared/types.js';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const cycle = (over: Partial<Cycle> = {}): Cycle => ({
  id: 'cycle-real-1',
  title: 'چرخه ۱۰ من',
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

const log = (over: Partial<DailyLog> & Pick<DailyLog, 'date'>): DailyLog => ({
  id: `log-${over.date}`,
  cycleId: 'cycle-real-1',
  createdAt: '',
  wakeUp: false,
  workout: false,
  study: false,
  journal: false,
  ...over,
});

describe('Command room IA content (owner ذ)', () => {
  it('speaks a cycle count, not a shelved rank or a return-to-battlefield order', () => {
    const standard = computeCycleMetrics(
      cycle(),
      [log({
        date: '2026-12-10',
        wakeUp: true, workout: true, study: true, journal: true,
      })],
      [cycle()],
      '2026-12-11',
      NO_GOAL_FOCUS,
    );
    assert.equal(standard.coachMessage, 'جمع این چرخه │ ۱ روز استاندارد.');
    assert.doesNotMatch(standard.coachMessage, /انضباط آهنین|میدان نبرد|بحران/);

    const slipped = computeCycleMetrics(
      cycle(),
      [log({ date: '2026-12-10', wakeUp: true })],
      [cycle()],
      '2026-12-11',
      NO_GOAL_FOCUS,
    );
    assert.match(slipped.coachMessage, /^جمع این چرخه │/);
    assert.match(slipped.coachMessage, /روز ناقص/);
    assert.doesNotMatch(slipped.coachMessage, /انضباط آهنین|میدان نبرد|سریعاً/);
  });

  it('keeps the cycle-end sentence when the period is over', () => {
    const ended = cycle({ endDate: '2026-12-10', lengthDays: 1 });
    const m = computeCycleMetrics(ended, [], [ended], '2026-12-11', NO_GOAL_FOCUS);
    assert.equal(m.coachMessage, 'دورهٔ چرخه تمام شد │ مرور پایان چرخه آماده است.');
  });

  it('does not host daily ticking, the battlefield due queue, or a telemetry side panel', () => {
    const files = [
      'src/features/dashboard/CycleDashboardView.tsx',
      'src/features/dashboard/components/DashboardOverviewTab.tsx',
      'src/features/dashboard/components/DashboardHeatmapTab.tsx',
      'src/features/dashboard/components/DashboardAnalyticsTab.tsx',
    ];
    for (const rel of files) {
      const src = read(rel);
      assert.doesNotMatch(src, /dueQueue|WeeklyReviewCard|GoalEndReviewCard|GoalsTodayBlock|PaymentModal|sidePanel/, rel);
      assert.doesNotMatch(src, /onToggleHabit|entity-card-habit|CheckTile|PillarTiles/, rel);
    }
    const view = read('src/features/dashboard/CycleDashboardView.tsx');
    assert.match(view, /همهٔ چرخه‌ها/);
    assert.match(view, /مرور پایان چرخه/);
    assert.match(view, /تنظیمات چرخه/);
    assert.doesNotMatch(view, /onSelectDate/);
  });

  it('keeps the cycle map as a status view, not a jump into the battle day', () => {
    const src = read('src/shared/components/charts/TacticalHeatmap90.tsx');
    assert.doesNotMatch(src, /onSelectDate|<button|پرش به روز نبرد|cursor-pointer/);
    assert.match(src, /وضعیت هر روز این چرخه در یک نما/);
    assert.match(src, /role="img"/);
  });

  it('keeps the fourth tab label «بیشتر»', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    assert.match(nav, /id: 'profile', label: 'بیشتر'/);
  });
});
