import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readAppShellSource } from '../contracts/appShellSource';

describe('App goals/modal/shell decompose (D3)', () => {
  const root = process.cwd();

  it('App.tsx composes goals orchestration, modal wiring, and shell routing hooks', () => {
    const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    assert.match(app, /from '\.\/app\/useAppGoalsOrchestration'/);
    assert.match(app, /from '\.\/app\/useAppModalWiring'/);
    assert.match(app, /from '\.\/app\/useAppShellRouting'/);
    assert.match(app, /useAppGoalsOrchestration\(/);
    assert.match(app, /useAppModalWiring\(/);
    assert.match(app, /useAppShellRouting\(/);
    assert.match(readAppShellSource(), /hydrateGoalsBundle/);
    // Handlers live in the extracted hook, not inline in App.
    assert.doesNotMatch(app, /const handleCreateGoal = useCallback/);
    assert.doesNotMatch(app, /const handleCreateReview = useCallback/);
  });

  it('extracted modules exist under src/app/', () => {
    for (const name of [
      'useAppGoalsOrchestration.ts',
      'useAppModalWiring.ts',
      'useAppShellRouting.ts',
      'goalsLoadHelpers.ts',
      'useAppToasts.ts',
      'useAppLogActions.ts',
      'useAppCycleActions.ts',
      'useAppBootSync.ts',
    ]) {
      assert.ok(fs.existsSync(path.join(root, 'src/app', name)), `${name} should exist`);
    }
  });

  it('App.tsx stays under the Wave 5 shrink target (< 1200 lines)', () => {
    const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    const lines = app.split('\n').length;
    assert.ok(lines < 1200, `App.tsx has ${lines} lines; expected < 1200 after the Wave 5 split`);
  });
});
