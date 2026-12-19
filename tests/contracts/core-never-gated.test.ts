/**
 * Offer boundary (ADR-004, offer.md §1): no subscription state may gate the Product core.
 * Core routes, core engines and core feature screens must not read plan or entitlement fields.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ENTITLEMENT_PATTERN =
  /\b(isVip|vipExpiresAt|vipSince|bootcampExpiresAt|vip_samurai|resolveOfferStatus|canReadGuideDay|canMarkGuideLessons|requireVip|isPaid)\b/;

const CORE_ROUTE_FILES = [
  'account.routes.ts',
  'cycles.routes.ts',
  'events.routes.ts',
  'goals.routes.ts',
  'health.routes.ts',
  'logs.routes.ts',
  'reviews.routes.ts',
  'revision.ts',
  'sync.routes.ts',
].map((f) => path.join('server/routes', f));

const CORE_DIRS = [
  'shared/engine',
  'src/features/battlefield',
  'src/features/cycles',
  'src/features/goals',
  'src/features/reviews',
  'src/features/archives',
  'src/features/dashboard',
  'src/features/autopsy',
  'src/features/court',
  'src/features/habits',
  'src/features/return-path',
];

function walk(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((entry) => {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(rel);
    return /\.(ts|tsx)$/.test(entry.name) ? [rel] : [];
  });
}

describe('Offer boundary: the Product core is never gated', () => {
  it('core route files exist (guards against a rename silently emptying the scan)', () => {
    for (const file of CORE_ROUTE_FILES) {
      assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} is missing; update this list`);
    }
  });

  it('core routes, engines and screens never read plan or entitlement fields', () => {
    const files = [...CORE_ROUTE_FILES, ...CORE_DIRS.flatMap(walk)];
    assert.ok(files.length > 50, 'scan covers the core');
    const offenders = files.filter((file) => ENTITLEMENT_PATTERN.test(fs.readFileSync(path.join(ROOT, file), 'utf8')));
    assert.deepEqual(offenders, []);
  });
});
