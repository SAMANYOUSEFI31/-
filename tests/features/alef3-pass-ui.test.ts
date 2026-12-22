/**
 * الف۳ (ADR-040 UI, PRD 4.2/5.1): the pass gate answers with a calm dialog (never an error toast or
 * a status code), the pause between seasons is a control in «گذرنامهٔ فصل», the payment dialog has
 * the shared anatomy, and the pause facts are one base for the panel and the server.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pauseSeasonFacts } from '../../shared/offer/entitlement.js';

const read = (rel: string) => fs.readFileSync(rel, 'utf8');
/** Source without comments, so a rule is checked on code and copy only. */
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('pass gate dialog', () => {
  it('season and goal refusals open PassRequiredDialog instead of an error toast', () => {
    const app = read('src/App.tsx');
    assert.equal((app.match(/onPassRequired: showPassRequired/g) || []).length, 2, 'season and goal');
    const host = read('src/app/AppModalHost.tsx');
    assert.match(host, /<PassRequiredDialog/);
    const actions = read('src/app/useAppCycleActions.ts');
    assert.match(actions, /if \(onPassRequired\) onPassRequired\(passRefusal\)/);
    assert.match(actions, /if \(onPassRequired\) onPassRequired\(result\.messageFa\)/);
  });

  it('the dialog shows no status code and no danger tone', () => {
    const src = code('src/features/payment/PassRequiredDialog.tsx');
    assert.doesNotMatch(src, /402/);
    assert.doesNotMatch(src, /PASS_REQUIRED|variant="danger/);
    assert.match(src, /دیدن گذرنامه‌ها/);
  });

  it('before the free first season the dialog leads to the season form, not to a purchase', () => {
    const src = code('src/features/payment/PassRequiredDialog.tsx');
    assert.match(src, /season_first/);
    assert.match(src, /شروع فصل/);
    assert.match(read('src/App.tsx'), /onStartSeasonFromPassRequired=\{\(\) => \{\s*setPassRequired\(null\);\s*setIsCreateCycleModalOpen\(true\);/);
  });

  it('a refused goal keeps its input: the old draft is consumed before the create runs', () => {
    const view = read('src/features/goals/GoalsView.tsx');
    const submit = view.slice(view.indexOf('onSubmit={(result) => {'));
    assert.ok(submit.indexOf('onContinueDraftConsumed?.()') < submit.indexOf('onCreateGoal(result)'));
  });
});

describe('«گذرنامهٔ فصل» panel', () => {
  const src = code('src/features/profile/components/SubscriptionPanel.tsx');
  it('offers pause and resume through the pass API', () => {
    // N4: the calls live in the shared handler, used by the panel and the pause bridge.
    assert.match(src, /usePassPause\(/);
    const handler = code('src/app/usePassPause.ts');
    assert.match(handler, /'\/api\/pass\/pause'/);
    assert.match(handler, /'\/api\/pass\/resume'/);
    assert.match(src, /pauseSeasonFacts\(/);
  });
  it('is a settings section: header outside the card, facts as rows, no amber', () => {
    assert.match(src, /<SectionHeader/);
    assert.match(src, /<List /);
    assert.doesNotMatch(src, /mastery|reward|Crown/);
  });
});

describe('payment dialog anatomy', () => {
  const src = read('src/features/payment/PaymentModal.tsx');
  it('uses DialogHeader, DialogBody and DialogActions, without a crown or section icon box', () => {
    assert.match(src, /<DialogHeader/);
    assert.match(src, /<DialogActions>/);
    assert.doesNotMatch(src, /Crown|ds-section-icon|ds-panel-header|ds-panel-actions/);
  });
});

describe('pauseSeasonFacts (one base for server and panel)', () => {
  const day = (id: string, endDate: string, extra: Record<string, unknown> = {}) => ({
    id,
    endDate,
    createdAt: '2026-11-01T00:00:00.000Z',
    ...extra,
  });
  it('ignores the sample and archived seasons, keeps an early-ended season live', () => {
    const facts = pauseSeasonFacts(
      [day('cycle-1', '2027-01-30'), day('a', '2027-01-30', { isArchived: true }), day('b', '2026-12-10')],
      '2026-12-20'
    );
    assert.equal(facts.hasOpenOrUpcomingSeason, false);
    assert.ok(facts.newestSeasonCreatedAt);
    const early = pauseSeasonFacts([day('c', '2026-12-25', { isArchived: true, endedEarlyAt: '2026-12-15' })], '2026-12-20');
    assert.equal(early.hasOpenOrUpcomingSeason, true);
  });
  it('the server route uses the same facts', () => {
    assert.match(read('server/routes/pass.routes.ts'), /pauseSeasonFacts\(await getUserCycles\(userId\), today\)/);
  });
});
