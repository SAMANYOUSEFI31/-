import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Server config / security dedupe', () => {
  const root = process.cwd();

  it('keeps canonical security and plans modules under server/config/', () => {
    assert.ok(fs.existsSync(path.join(root, 'server/config/security.ts')));
    assert.ok(fs.existsSync(path.join(root, 'server/config/plans.ts')));
  });

  it('has no root compatibility barrels (server/db.ts, server/plans.ts, server/security.ts)', () => {
    for (const legacy of ['server/db.ts', 'server/plans.ts', 'server/security.ts']) {
      assert.equal(fs.existsSync(path.join(root, legacy)), false, `${legacy} must stay deleted`);
    }
  });

  it('points Express middleware security helpers at the config module', () => {
    const middleware = fs.readFileSync(path.join(root, 'server/middleware/security.ts'), 'utf8');
    assert.match(middleware, /from '\.\.\/config\/security\.js'/);
  });

  it('routes plan lookups through server/config/plans', () => {
    const dbIndex = fs.readFileSync(path.join(root, 'server/db/index.ts'), 'utf8');
    const subscriptions = fs.readFileSync(path.join(root, 'server/db/subscriptions.ts'), 'utf8');
    assert.match(dbIndex, /from '\.\.\/config\/plans\.js'/);
    assert.match(subscriptions, /from '\.\.\/config\/plans\.js'/);
  });
});
