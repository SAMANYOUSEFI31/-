import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('App shell extract (PR11)', () => {
  const root = process.cwd();

  it('keeps App.tsx as orchestrator that composes tab shell, modal host, and impersonation banner', () => {
    const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    assert.match(app, /from '\.\/app\/AppTabShell'/);
    assert.match(app, /from '\.\/app\/AppModalHost'/);
    assert.match(app, /from '\.\/app\/AppImpersonationBanner'/);
    assert.match(app, /<AppTabShell[\s\S]*?\/>/);
    assert.match(app, /<AppModalHost[\s\S]*?\/>/);
    assert.match(app, /createSyncOrchestrator/);
    assert.match(app, /bindBootAuthAndRequestSync/);
    assert.match(app, /migrateLegacyGlobalQueue\(\)/);
    assert.doesNotMatch(app, /from '\.\/features\/battlefield\/BattlefieldView'/);
    assert.doesNotMatch(app, /from '\.\/features\/autopsy\/AutopsyModal'/);
  });

  it('defines presentational shell modules under src/app/', () => {
    for (const name of ['AppTabShell.tsx', 'AppModalHost.tsx', 'AppImpersonationBanner.tsx']) {
      assert.ok(fs.existsSync(path.join(root, 'src/app', name)), `${name} should exist`);
    }
    const tabShell = fs.readFileSync(path.join(root, 'src/app/AppTabShell.tsx'), 'utf8');
    assert.match(tabShell, /BattlefieldView/);
    assert.match(tabShell, /id="main-content"/);
    const modalHost = fs.readFileSync(path.join(root, 'src/app/AppModalHost.tsx'), 'utf8');
    assert.match(modalHost, /AutopsyModal/);
    assert.match(modalHost, /FirstRunTour/);
    assert.match(modalHost, /CreateCycleModal/);
  });
});
