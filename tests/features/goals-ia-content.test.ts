/**
 * Goals tab content vs locked IA §۴.۳ (owner ذ).
 * The tab owns the goal tree, habit check-in counts, and the end review when due.
 * It does not host the home 10/10 reward, the cycle heatmap, VIP, or today's battlefield ticks.
 * Today's due habits stay on the battlefield with a link here.
 */
import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { firstUnsnoozedDueGoal } from '../../src/features/goals/goalEndReview.js';
import { snoozeGoalEnd } from '../../src/features/battlefield/dueQueue.js';
import type { Goal, Review } from '../../shared/types.js';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const goal = (over: Partial<Goal> & Pick<Goal, 'id' | 'endDate'>): Goal => ({
  title: over.id,
  startDate: '2026-01-01',
  status: 'active',
  ...over,
});

describe('Goals tab IA content (owner ذ)', () => {
  it('shows one unsnoozed due goal, and keeps a snoozed goal off the card', () => {
    const first = goal({ id: 'older', endDate: '2026-01-10' });
    const second = goal({ id: 'newer', endDate: '2026-01-12' });
    const today = '2026-01-20';
    const now = Date.parse('2026-01-20T12:00:00Z');
    assert.equal(firstUnsnoozedDueGoal([first, second], [], today, {}, now)?.id, 'older');

    const snoozed = snoozeGoalEnd({}, 'older', now);
    assert.equal(firstUnsnoozedDueGoal([first, second], [], today, snoozed, now)?.id, 'newer');

    const decided: Review[] = [{
      id: 'r1',
      scope: 'goal_end',
      goalId: 'newer',
      periodStart: second.startDate,
      periodEnd: second.endDate,
      decision: 'complete',
    }];
    assert.equal(firstUnsnoozedDueGoal([first, second], decided, today, snoozed, now), null);
  });

  it('owns the tree, the end review, and habit check-in counts on the Goals tab', () => {
    const list = read('src/features/goals/GoalsView.tsx');
    const detail = read('src/features/goals/GoalDetailView.tsx');
    const calendar = read('src/features/goals/GoalDayKindCalendar.tsx');
    const shell = read('src/app/AppTabShell.tsx');

    assert.match(list, /افزودن هدف/);
    assert.match(list, /goalReviewDue/);
    assert.match(list, /مرور پایان/);
    assert.match(list, /regionId="goals-end-review"/);
    assert.match(detail, /regionId="goals-detail-end-review"/);
    assert.match(detail, /چک‌این/);
    assert.match(calendar, /روزهای بازهٔ همین هدف/);
    assert.match(shell, /<GoalsView[\s\S]*?onGoalEndDecide=\{onGoalEndDecide\}/);
  });

  it('does not host the home score reward, the cycle heatmap, VIP, or battlefield ticking', () => {
    const files = [
      'src/features/goals/GoalsView.tsx',
      'src/features/goals/GoalDetailView.tsx',
      'src/features/goals/GoalEndReviewSlot.tsx',
      'src/features/goals/GoalDayKindCalendar.tsx',
      'src/features/goals/CreateGoalFlow.tsx',
    ];
    for (const rel of files) {
      const src = read(rel);
      assert.doesNotMatch(src, /TacticalHeatmap90|PaymentModal|bootcamp|onUpdateLog|text-reward|Award|entity-card-habit|CheckTile|PillarTiles|onToggleGoalHabitDone/, rel);
      // PRD 3.2 (five-wave): only the goal's own detail ticks today's step, through the same
      // block and handlers as the Battlefield; the list stays a list.
      if (rel !== 'src/features/goals/GoalDetailView.tsx') assert.doesNotMatch(src, /GoalsTodayBlock/, rel);
    }
  });

  it('ticks today in goal detail through the Battlefield block, without the mission pick', () => {
    const detail = read('src/features/goals/GoalDetailView.tsx');
    const view = read('src/features/goals/GoalsView.tsx');
    const shell = read('src/app/AppTabShell.tsx');
    assert.match(detail, /<GoalsTodayBlock[\s\S]*?idPrefix="goal-detail-today"[\s\S]*?hideWhenEmpty/);
    assert.doesNotMatch(detail, /onPinMission|missionHabitId|onOpenGoals/);
    assert.match(view, /onToggleHabitDone=\{onToggleHabitDone\}/);
    assert.match(shell, /onToggleHabitDone=\{onToggleGoalHabitDone\}/);
  });

  it('shows a calm, non-blocking notice above the overload threshold', () => {
    const view = read('src/features/goals/GoalsView.tsx');
    assert.match(view, /GOAL_OVERLOAD_THRESHOLD/);
    assert.match(view, /id="goals-overload-notice"/);
    assert.doesNotMatch(view, /goals-overload-notice[\s\S]{0,200}disabled/);
  });

  it('leaves today\'s due habits on the battlefield, with the link to this tab', () => {
    const today = read('src/features/goals/GoalsTodayBlock.tsx');
    const battlefield = readBattlefieldSource();
    assert.match(today, /همهٔ اهداف/);
    assert.match(today, /<ListRow[\s\S]*?<StatusMark /);
    assert.doesNotMatch(today, /parentId|CreateGoal/);
    assert.match(battlefield, /GoalsTodayBlock/);
    assert.match(battlefield, /GoalEndReviewCard/);
    assert.match(battlefield, /useGoalEndSnooze/);
  });
});
