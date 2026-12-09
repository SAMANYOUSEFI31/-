import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Server config / security dedupe (PR10)', () => {
  const root = process.cwd();

  it('keeps canonical security and plans modules under server/config/', () => {
    assert.ok(fs.existsSync(path.join(root, 'server/config/security.ts')));
    assert.ok(fs.existsSync(path.join(root, 'server/config/plans.ts')));
  });

  it('keeps compatibility barrels at the legacy server/security.ts and server/plans.ts paths', () => {
    const securityBarrel = fs.readFileSync(path.join(root, 'server/security.ts'), 'utf8');
    const plansBarrel = fs.readFileSync(path.join(root, 'server/plans.ts'), 'utf8');
    assert.match(securityBarrel, /export \* from '\.\/config\/security\.js'/);
    assert.match(plansBarrel, /export \* from '\.\/config\/plans\.js'/);
  });

  it('points Express middleware security helpers at the config module', () => {
    const middleware = fs.readFileSync(path.join(root, 'server/middleware/security.ts'), 'utf8');
    assert.match(middleware, /from '\.\.\/config\/security\.js'/);
  });

  it('keeps server/db.ts as a compatibility barrel over domain modules (not db/index)', () => {
    // Re-exporting through db/index creates a circular load with auth→db→security and
    // breaks JWT verification in payment integrity tests (401 instead of 503).
    const dbBarrel = fs.readFileSync(path.join(root, 'server/db.ts'), 'utf8');
    assert.match(dbBarrel, /export \* from '\.\/db\/base'/);
    assert.match(dbBarrel, /export \* from '\.\/db\/users'/);
    assert.match(dbBarrel, /export \* from '\.\/db\/subscriptions'/);
    assert.doesNotMatch(dbBarrel, /export \* from '\.\/db\/index/);
  });

  it('routes plan lookups through server/config/plans', () => {
    const dbIndex = fs.readFileSync(path.join(root, 'server/db/index.ts'), 'utf8');
    const subscriptions = fs.readFileSync(path.join(root, 'server/db/subscriptions.ts'), 'utf8');
    assert.match(dbIndex, /from '\.\.\/config\/plans\.js'/);
    assert.match(subscriptions, /from '\.\.\/config\/plans\.js'/);
  });
});
