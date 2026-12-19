import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';
import { classifyReplayResponse } from '../../src/sync/offlineQueue/replayLock.js';

const root = process.cwd();

describe('S5 hardening: flags off + undo classification', () => {
  it('production defaults keep goals surfaces ON and allow explicit OFF', () => {
    const on = resolveFeatureFlags({
      APP_ENV: 'production',
      NODE_ENV: 'production',
    });
    assert.equal(on.goals, true);
    assert.equal(on.habitBank, true);
    assert.equal(on.analyticsEvents, true);

    const off = resolveFeatureFlags({
      APP_ENV: 'production',
      NODE_ENV: 'production',
      FEATURE_FLAG_GOALS: 'false',
      FEATURE_FLAG_HABIT_BANK: 'false',
      FEATURE_FLAG_WEEKLY_REVIEW: 'false',
      FEATURE_FLAG_ANALYTICS_EVENTS: 'false',
    });
    assert.equal(off.goals, false);
    assert.equal(off.habitBank, false);
    assert.equal(off.weeklyReview, false);
    assert.equal(off.analyticsEvents, false);
  });

  it('DELETE_GOAL_CHECKIN 404 is SUCCESS (idempotent undo)', () => {
    assert.equal(classifyReplayResponse(404, 'DELETE_GOAL_CHECKIN'), 'SUCCESS');
    assert.equal(classifyReplayResponse(404, 'UPSERT_GOAL_CHECKIN'), 'ENTITY_MISSING');
    assert.equal(classifyReplayResponse(409, 'DELETE_GOAL_CHECKIN'), 'CONFLICT_DEFERRED');
  });

  it('App undo path calls deleteGoalCheckinRemote (not local-only)', () => {
    const goalsOrchestration = fs.readFileSync(
      path.join(root, 'src/app/useAppGoalsOrchestration.ts'),
      'utf8'
    );
    const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    const shell = `${app}\n${goalsOrchestration}`;
    assert.match(shell, /deleteGoalCheckinRemote/);
    assert.doesNotMatch(
      shell,
      /synced server delete is a known gap|no DELETE checkin API/
    );
  });

  it('admin stays on three sub-tabs and hosts discipline KPIs inside analytics', () => {
    const adminView = fs.readFileSync(
      path.join(root, 'src/features/admin/AdminView.tsx'),
      'utf8'
    );
    const analytics = fs.readFileSync(
      path.join(root, 'src/features/admin/components/AdminAnalyticsTab.tsx'),
      'utf8'
    );
    assert.match(adminView, /'analytics'|\"analytics\"/);
    assert.match(adminView, /'users'|\"users\"/);
    assert.match(adminView, /'subscriptions'|\"subscriptions\"/);
    assert.doesNotMatch(adminView, /retention['\"]?\s*:/);
    assert.match(adminView, /discipline-kpis/);
    assert.match(analytics, /AdminDisciplineKpisPanel/);
  });
});
