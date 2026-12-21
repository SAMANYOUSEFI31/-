/**
 * Wave 1.4 — analyticsOptOut mapping, payment local apply, profile 401/400,
 * guest boot skip, profile refresh guards, cycle id entropy.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mapPrismaUser } from '../../server/db/subscriptions.js';
import { makeClientCycleId } from '../../shared/utils/clientCycleId.js';
import { readAppShellSource } from '../contracts/appShellSource';

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
}

describe('Wave 1.4 client stability', () => {
  describe('mapPrismaUser in subscriptions', () => {
    it('keeps analyticsOptOut true and false', () => {
      const optedOut = mapPrismaUser({
        id: 'u-opt',
        analyticsOptOut: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      });
      const optedIn = mapPrismaUser({
        id: 'u-in',
        analyticsOptOut: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      });
      assert.equal(optedOut.analyticsOptOut, true);
      assert.equal(optedIn.analyticsOptOut, false);
    });
  });

  describe('makeClientCycleId', () => {
    it('adds a random component beyond Date.now()', () => {
      const a = makeClientCycleId();
      const b = makeClientCycleId();
      assert.match(a, /^cycle-/);
      assert.notEqual(a, b);
      assert.ok(a.length > `cycle-${Date.now()}`.length);
    });
  });

  describe('App.tsx and profile actions wiring', () => {
    const app = readAppShellSource();
    const profile = readSrc('src/app/useAppProfileActions.ts');

    it('skips guest boot calls to /api/cycles and /api/logs when token is empty', () => {
      assert.match(
        app,
        /currentToken \? fetch\('\/api\/cycles', \{ headers \}\)\.catch\(\(\) => null\) : Promise\.resolve\(null\)/
      );
      assert.match(
        app,
        /currentToken \? fetch\('\/api\/logs', \{ headers \}\)\.catch\(\(\) => null\) : Promise\.resolve\(null\)/
      );
    });

    it('applies payment success locally without PUT /api/user/profile', () => {
      assert.match(app, /onUpgradeSuccess=\{handleUpgradeSuccess\}/);
      assert.doesNotMatch(app, /onUpgradeSuccess=\{handleUpdateUserProfile\}/);
      const upgrade = profile.slice(
        profile.indexOf('const handleUpgradeSuccess'),
        profile.indexOf('const handleRefreshUserProfile')
      );
      assert.match(upgrade, /setSystemState/);
      assert.doesNotMatch(upgrade, /\/api\/user\/profile/);
    });

    it('routes profile 401 to session expiry and 400 to rollback', () => {
      const handler = profile.slice(
        profile.indexOf('const handleUpdateUserProfile'),
        profile.indexOf('const handleUpgradeSuccess')
      );
      assert.match(handler, /res\.status === 401[\s\S]*surfaceSessionExpired\(\)/);
      assert.match(handler, /res\.status === 400[\s\S]*rollbackProfile/);
      assert.doesNotMatch(
        handler,
        /res\.status === 401[\s\S]{0,400}enqueueOfflineMutation/
      );
      assert.doesNotMatch(
        handler,
        /res\.status === 400[\s\S]{0,400}اینترنت در دسترس نیست/
      );
    });

    it('refreshes profile only after res.ok and verifyActiveAccount', () => {
      const refresh = profile.slice(profile.indexOf('const handleRefreshUserProfile'));
      assert.match(refresh, /if \(!res\.ok\) return/);
      assert.match(refresh, /verifyActiveAccount\(activeAccountRef\.current, initialOwner\)/);
      assert.match(refresh, /res\.status === 401[\s\S]*surfaceSessionExpired\(\)/);
      assert.match(app, /onRefreshUserProfile=\{handleRefreshUserProfile\}/);
    });

    it('creates cycles with makeClientCycleId', () => {
      assert.match(app, /id: makeClientCycleId\(\)/);
      assert.doesNotMatch(app, /id: `cycle-\$\{Date\.now\(\)\}`/);
    });
  });
});
