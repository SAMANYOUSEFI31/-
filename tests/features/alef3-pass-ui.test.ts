/**
 * الف۳ (ADR-040 UI, PRD 4.2/5.1): the pass gate answers with a calm dialog (never an error toast or
 * a status code), «گذرنامهٔ فصل» shows season months with nothing to pause or cancel (ADR-047), and
 * the payment dialog has the shared anatomy.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { endOfPassDay, passGateToday } from '../../shared/offer/entitlement.js';
import { addDaysToDate, formatPersianDate } from '../../shared/utils/dateUtils.js';
import { SubscriptionPanel } from '../../src/features/profile/components/SubscriptionPanel.js';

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
    assert.match(actions, /if \(onPassRequired\) onPassRequired\(opening\.termsFa\)/);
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
  const now = new Date('2027-02-10T12:00:00.000Z');
  const panel = (pass: Record<string, unknown>) =>
    renderToStaticMarkup(React.createElement(SubscriptionPanel, { userProfile: { id: 'u', ...pass } as any, onOpenPaymentModal: () => {}, now }));

  it('shows the months left and how far the opened ones reach; no pause anywhere', () => {
    const last = addDaysToDate(passGateToday(now.getTime()), 40);
    const html = panel({ passPlanId: 'cycle_pass_90d', passMonthsLeft: 1, passExpiresAt: endOfPassDay(last) });
    assert.match(html, /۱ ماه/);
    assert.ok(html.includes(formatPersianDate(last)));
    assert.doesNotMatch(html, /pass-ending-notice/);
    assert.doesNotMatch(src, /مکث|[Pp]ause/);
  });
  it('the renewal notice comes only when nothing is left to open', () => {
    const passExpiresAt = endOfPassDay(addDaysToDate(passGateToday(now.getTime()), 3));
    assert.match(panel({ passPlanId: 'cycle_pass_90d', passMonthsLeft: 0, passExpiresAt }), /pass-ending-notice/);
    assert.doesNotMatch(panel({ passPlanId: 'cycle_pass_90d', passMonthsLeft: 2, passExpiresAt }), /pass-ending-notice/);
    assert.doesNotMatch(panel({}), /pass-ending-notice|pass-months-row/);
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
