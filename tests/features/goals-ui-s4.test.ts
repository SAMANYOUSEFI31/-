import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'path';
import {
  normalizePathname,
  resolveTabFromPath,
  getPathForTab,
} from '../../src/app/routing/routerUtils.js';
import { resolveDocumentTitle } from '../../src/shared/pwa/documentTitle.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';
import { goalReviewDue } from '../../shared/engine/goalsEngine.js';

const root = process.cwd();

describe('S4 Goals UI + reviews + bank pickers', () => {
  it('resolves /goals route and document title', () => {
    const res = resolveTabFromPath('/goals');
    assert.equal(res.tab, 'goals');
    assert.equal(res.canonicalPath, '/goals');
    assert.equal(res.isKnown, true);
    assert.equal(normalizePathname('/more/goals/'), '/more/goals');
    assert.equal(resolveTabFromPath('/more/goals').tab, 'goals');
    assert.equal(getPathForTab('goals'), '/goals');
    assert.match(resolveDocumentTitle('goals'), /اهداف/);
  });

  it('keeps compact bottom nav at 3 tabs and adds Goals on rail when flagged', () => {
    const navbar = fs.readFileSync(
      path.join(root, 'src/shared/components/layout/Navbar.tsx'),
      'utf8'
    );
    assert.match(navbar, /grid-cols-3|mainTabs/);
    assert.match(navbar, /railTabs/);
    assert.match(navbar, /id: 'goals'/);
    assert.match(navbar, /goalsEnabled/);
    // Mobile still receives mainTabs (3), rail receives railTabs
    assert.match(navbar, /mainTabs=\{mainTabs\}/);
    assert.match(navbar, /mainTabs=\{railTabs\}/);
  });

  it('ships GoalsView, GoalsTodayBlock, GoalEndReviewCard, HabitBankPicker behind flags', () => {
    const goalsView = fs.readFileSync(path.join(root, 'src/features/goals/GoalsView.tsx'), 'utf8');
    const today = fs.readFileSync(path.join(root, 'src/features/goals/GoalsTodayBlock.tsx'), 'utf8');
    const endCard = fs.readFileSync(
      path.join(root, 'src/features/goals/GoalEndReviewCard.tsx'),
      'utf8'
    );
    const createFlow = fs.readFileSync(
      path.join(root, 'src/features/goals/CreateGoalFlow.tsx'),
      'utf8'
    );
    const bank = fs.readFileSync(path.join(root, 'src/features/goals/HabitBankPicker.tsx'), 'utf8');
    const battlefield = fs.readFileSync(
      path.join(root, 'src/features/battlefield/BattlefieldView.tsx'),
      'utf8'
    );
    const shell = fs.readFileSync(path.join(root, 'src/app/AppTabShell.tsx'), 'utf8');
    const profile = fs.readFileSync(
      path.join(root, 'src/features/profile/ProfileSettingsView.tsx'),
      'utf8'
    );

    assert.match(goalsView, /افزودن هدف/);
    assert.match(createFlow, /goal_create_started/);
    assert.match(createFlow, /goal_create_abandoned/);
    assert.match(bank, /bank_opened/);
    assert.match(endCard, /review_shown/);
    assert.match(endCard, /scope: 'goal_end'/);
    assert.match(endCard, /GOAL_END_REVIEW_COPY|تمام شد/);
    assert.match(endCard, /copy\.complete\.labelFa|تمام شد/);
    assert.match(endCard, /copy\.continue\.labelFa|ادامه/);
    assert.match(endCard, /copy\.adjust\.labelFa|تنظیم مسیر/);
    assert.match(endCard, /copy\.end\.labelFa|پایان/);
    assert.match(endCard, /onDecide\('stop'/);
    assert.match(today, /اهداف امروز/);
    assert.match(today, /نشد/);
    assert.match(battlefield, /GoalsTodayBlock/);
    assert.match(battlefield, /GoalEndReviewCard/);
    assert.match(shell, /activeTab === 'goals' && goalsEnabled/);
    assert.match(profile, /more-tab-goals-entry|onNavigateToGoals/);
  });

  it('uses Dialog + Escape-capable overlays for create/edit flows', () => {
    const createFlow = fs.readFileSync(
      path.join(root, 'src/features/goals/CreateGoalFlow.tsx'),
      'utf8'
    );
    const detail = fs.readFileSync(
      path.join(root, 'src/features/goals/GoalDetailView.tsx'),
      'utf8'
    );
    assert.match(createFlow, /from '..\/..\/shared\/components\/overlay\/Dialog'/);
    assert.match(detail, /Dialog/);
  });

  it('avoids semantic amber/emerald/orange/red/violet tokens in goals chrome', () => {
    const files = [
      'src/features/goals/GoalsView.tsx',
      'src/features/goals/GoalsTodayBlock.tsx',
      'src/features/goals/GoalEndReviewCard.tsx',
      'src/features/goals/CreateGoalFlow.tsx',
      'src/features/goals/GoalSoftChecks.tsx',
      'src/features/goals/DimensionChips.tsx',
      'src/features/goals/HabitBankPicker.tsx',
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(root, rel), 'utf8');
      assert.doesNotMatch(src, /text-amber|bg-amber|text-emerald|bg-emerald|text-orange|bg-orange|text-red-|bg-red-|text-purple|bg-purple|text-violet|bg-violet/);
    }
  });

  it('production defaults enable goals flags after S4', () => {
    const flags = resolveFeatureFlags({ APP_ENV: 'production', NODE_ENV: 'production' });
    assert.equal(flags.goals, true);
    assert.equal(flags.goalHierarchy, true);
    assert.equal(flags.habitBank, true);
  });

  it('goalReviewDue still drives end-review badge eligibility', () => {
    assert.equal(
      goalReviewDue(
        { id: 'g1', endDate: '2026-01-01', status: 'active' },
        [],
        '2026-01-10'
      ),
      true
    );
    assert.equal(
      goalReviewDue(
        { id: 'g1', endDate: '2026-01-01', status: 'active' },
        [{ scope: 'goal_end', goalId: 'g1', decision: 'complete' }],
        '2026-01-10'
      ),
      false
    );
  });

  it('Home fifth-habit picker is every-day-only and flag-gated', () => {
    const picker = fs.readFileSync(
      path.join(root, 'src/features/goals/HomeFifthHabitBankPicker.tsx'),
      'utf8'
    );
    const createCycle = fs.readFileSync(
      path.join(root, 'src/features/cycles/CreateCycleModal.tsx'),
      'utf8'
    );
    assert.match(picker, /everyDayOnly/);
    assert.match(picker, /habitBank/);
    assert.match(createCycle, /HomeFifthHabitBankPicker/);
  });

  it('goal mutation helpers and replay strip client-only keys for strict zod', () => {
    const mutations = fs.readFileSync(
      path.join(root, 'src/features/goals/goalsMutations.ts'),
      'utf8'
    );
    const replay = fs.readFileSync(
      path.join(root, 'src/sync/offlineQueue/replay.ts'),
      'utf8'
    );
    assert.match(mutations, /Bodies must match strict zod schemas/);
    assert.doesNotMatch(mutations, /JSON\.stringify\(\{\s*\.\.\.payload,\s*clientOperationId/);
    assert.match(replay, /case 'CREATE_GOAL'/);
    assert.match(replay, /title: p\.title/);
    assert.match(replay, /goalHabitId: p\.goalHabitId/);
    // Must not dump full payload with isSynced/goalId into create habit wire body
    assert.doesNotMatch(
      replay.slice(replay.indexOf("case 'CREATE_GOAL_HABIT'"), replay.indexOf("case 'UPDATE_GOAL_HABIT'")),
      /\.\.\.item\.payload/
    );
  });
});
