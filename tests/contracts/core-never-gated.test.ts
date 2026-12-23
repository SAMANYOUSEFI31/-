/**
 * Offer boundary (ADR-047, offer.md §1): the Cycle Pass gates exactly three writes —
 * `POST /api/cycles` (a new season), `POST /api/cycles/:id/continue` (a season's next month) and
 * `POST /api/goals` (a new goal). Nothing else in the
 * Product core may read plan or entitlement fields: logging any day, ticking goals,
 * reviews, history, sync, export and account deletion stay open without a pass.
 * The HTTP side of the same promise: tests/server/wave-5-cycle-pass-gate.test.ts.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ENTITLEMENT_PATTERN =
  /\b(isVip|vipExpiresAt|vipSince|bootcampExpiresAt|vip_samurai|resolveOfferStatus|canReadGuideDay|canMarkGuideLessons|requireVip|isPaid|passPlanId|passExpiresAt|passMonthsLeft|passMonths|passPausedAt|passLastPauseAt|freeSeasonEndsOn|hasUsablePass|decideSeasonStart|decideSeasonContinue|decideGoalCreate|monthsHeld|spendPassMonths|entitlement)\b/;

/** The one gate module core routes may import, and exactly where it is called. */
const GATE_IMPORT = /from '\.\.\/offer\/passGate\.js'/;
const GATE_CALLS: Record<string, { fn: string; route: string }[]> = {
  'server/routes/cycles.routes.ts': [
    { fn: 'startGatedSeason', route: "app.post('/api/cycles'" },
    { fn: 'continueGatedSeason', route: 'validateBody(continueCycleSchema)' },
  ],
  'server/routes/goals.routes.ts': [{ fn: 'admitGoalCreate', route: 'validateBody(createGoalSchema)' }],
};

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

  it('only the season start, season continue and goal create handlers import the gate, each calling it exactly once', () => {
    const importers = CORE_ROUTE_FILES.filter((file) => GATE_IMPORT.test(fs.readFileSync(path.join(ROOT, file), 'utf8')));
    assert.deepEqual(importers.sort(), Object.keys(GATE_CALLS).sort());
    const calls = Object.entries(GATE_CALLS).flatMap(([file, list]) => list.map((call) => ({ file, ...call })));
    for (const { file, fn, route } of calls) {
      const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
      assert.equal(src.split(`${fn}(`).length - 1, 1, `${file}: ${fn} must be called exactly once`);
      // The call sits inside the create handler: after its route line, before the next route.
      const routeAt = src.indexOf(route);
      const callAt = src.indexOf(`${fn}(`);
      const nextRoute = src.indexOf('app.', routeAt + route.length);
      assert.ok(routeAt >= 0 && callAt > routeAt && (nextRoute === -1 || callAt < nextRoute), `${file}: ${fn} outside ${route}`);
    }
  });

  it('the gate module answers 402 only through the shared decision functions (One Base)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/offer/passGate.ts'), 'utf8');
    assert.match(src, /decideGoalCreate\(/);
    const seasons = fs.readFileSync(path.join(ROOT, 'server/db/cycles.ts'), 'utf8');
    assert.match(seasons, /decideSeasonStart\(/);
    assert.match(seasons, /decideSeasonContinue\(/);
    assert.equal((src.match(/status\(402\)/g) || []).length, 1, 'one 402 writer');
  });
});
