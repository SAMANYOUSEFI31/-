import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REQUIRED_TABLES,
  REQUIRED_FOREIGN_KEYS,
  REQUIRED_UNIQUE_CONTRACTS,
  EXPECTED_INCREMENTAL_MIGRATIONS,
} from '../../scripts/preflight-assessment.ts';
import { PRODUCTION_DEFAULT_OFF_FLAGS, resolveFeatureFlags } from '../../shared/config/featureFlags.js';
import { HABIT_BANK_VERSION, DIMENSIONS, HABIT_BANK } from '../../shared/data/habitBank.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('S3 Goals data-layer contracts', () => {
  it('schema declares Goal / GoalHabit / GoalCheckin with cascade inventory', () => {
    const schema = fs.readFileSync(path.join(root, 'prisma/schema.prisma'), 'utf8');
    assert.match(schema, /model Goal \{/);
    assert.match(schema, /model GoalHabit \{/);
    assert.match(schema, /model GoalCheckin \{/);
    assert.match(schema, /onDelete: Cascade/);
    assert.match(schema, /onDelete: SetNull/);
    assert.ok(REQUIRED_TABLES.includes('Goal' as any));
    assert.ok(REQUIRED_TABLES.includes('GoalHabit' as any));
    assert.ok(REQUIRED_TABLES.includes('GoalCheckin' as any));
    assert.ok(
      REQUIRED_FOREIGN_KEYS.some(
        (fk) => fk.table === 'GoalCheckin' && fk.column === 'goalHabitId' && fk.deleteRule === 'CASCADE'
      )
    );
    assert.ok(
      REQUIRED_FOREIGN_KEYS.some(
        (fk) => fk.table === 'Goal' && fk.column === 'parentId' && fk.deleteRule === 'SET NULL'
      )
    );
    assert.ok(
      REQUIRED_UNIQUE_CONTRACTS.some(
        (u) => u.table === 'GoalCheckin' && u.columns.join(',') === 'goalHabitId,date'
      )
    );
    assert.ok(EXPECTED_INCREMENTAL_MIGRATIONS.includes('20261210_s3_goals_habits_checkins'));
    assert.ok(
      EXPECTED_INCREMENTAL_MIGRATIONS.includes('20261210_w1_habit_implementation_intention')
    );
    assert.match(schema, /intentionCue\s+String\?/);
    assert.match(schema, /intentionFallback\s+String\?/);
  });

  it('migration SQL and dual-backend modules exist', () => {
    const mig = path.join(
      root,
      'prisma/migrations/20261210_s3_goals_habits_checkins/migration.sql'
    );
    assert.equal(fs.existsSync(mig), true);
    const sql = fs.readFileSync(mig, 'utf8');
    assert.match(sql, /CREATE TABLE IF NOT EXISTS "Goal"/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS "GoalHabit"/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS "GoalCheckin"/);
    const w1 = path.join(
      root,
      'prisma/migrations/20261210_w1_habit_implementation_intention/migration.sql'
    );
    assert.equal(fs.existsSync(w1), true);
    assert.match(fs.readFileSync(w1, 'utf8'), /intentionCue/);
    assert.equal(fs.existsSync(path.join(root, 'server/db/goals.ts')), true);
    assert.equal(fs.existsSync(path.join(root, 'server/routes/goals.routes.ts')), true);
    assert.equal(fs.existsSync(path.join(root, 'shared/engine/goalsEngine.ts')), true);
    assert.equal(fs.existsSync(path.join(root, 'shared/data/habitBank.ts')), true);
  });

  it('routes are mounted; S4 ships goals flags ON in production (still env-overridable)', () => {
    const index = fs.readFileSync(path.join(root, 'server/routes/index.ts'), 'utf8');
    assert.match(index, /registerGoalsRoutes/);
    const goalsRoutes = fs.readFileSync(path.join(root, 'server/routes/goals.routes.ts'), 'utf8');
    assert.match(goalsRoutes, /\/api\/goals/);
    assert.match(goalsRoutes, /\/api\/goal-checkins/);
    assert.match(goalsRoutes, /FEATURE_DISABLED/);
    // S3 left these OFF; S4 UI stage flips production defaults ON (intentional contract change).
    assert.equal(PRODUCTION_DEFAULT_OFF_FLAGS.includes('goals'), false);
    assert.equal(PRODUCTION_DEFAULT_OFF_FLAGS.includes('goalHierarchy'), false);
    assert.equal(PRODUCTION_DEFAULT_OFF_FLAGS.includes('habitBank'), false);
    const prod = resolveFeatureFlags({ APP_ENV: 'production', NODE_ENV: 'production' });
    assert.equal(prod.goals, true);
    assert.equal(prod.goalHierarchy, true);
    assert.equal(prod.habitBank, true);
    const forcedOff = resolveFeatureFlags({
      APP_ENV: 'production',
      NODE_ENV: 'production',
      FEATURE_FLAG_GOALS: 'false',
    });
    assert.equal(forcedOff.goals, false);
  });

  it('habit bank version/dimensions locked for S3 (+ W1 intention template item)', () => {
    assert.equal(HABIT_BANK_VERSION, 2);
    assert.equal(DIMENSIONS.length, 7);
    assert.equal(HABIT_BANK.length, 36);
    assert.ok(HABIT_BANK.some((i) => i.id === 'focus_if_then' && i.intentionCue));
  });

  it('offline mutation types include Goals family', () => {
    const types = fs.readFileSync(path.join(root, 'shared/types.ts'), 'utf8');
    for (const t of [
      'CREATE_GOAL',
      'UPDATE_GOAL',
      'ARCHIVE_GOAL',
      'CREATE_GOAL_HABIT',
      'UPDATE_GOAL_HABIT',
      'UPSERT_GOAL_CHECKIN',
    ]) {
      assert.match(types, new RegExp(`'${t}'`));
    }
  });
});
