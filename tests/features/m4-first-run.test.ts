/**
 * M4 — first run (ADR-027, brief docs/design/briefs/M4.md): promise screen, read-only sample,
 * tour does not auto-open on day zero, minimal create-cycle with a persisted draft, no auth wall,
 * real reset. Static guards target the goal (not pixels); pure functions are tested directly.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PROMISE_SENTENCE_FA,
  FIRST_RUN_COPY,
  hasRealCycle,
  hasSampleCycle,
  promiseSeenStorageKey,
  shouldShowPromiseScreen,
  shouldAutoOpenTour,
  isSampleReadOnly,
} from '../../shared/engine/firstRun.js';
import {
  readCreateCycleDraft,
  writeCreateCycleDraft,
  clearCreateCycleDraft,
  isCreateCycleDraftEmpty,
  createCycleDraftKey,
} from '../../src/features/cycles/createCycleDraft.js';
import { RESET_EFFECT_COPY } from '../../src/features/cycles/ResetConfirmationModal.js';
import { RESET_DATA_CONFIRM_PHRASE as CLIENT_PHRASE } from '../../shared/config/resetData.js';
import { RESET_DATA_CONFIRM_PHRASE as SERVER_PHRASE } from '../../server/utils/validation.js';
import { readAppShellSource } from '../contracts/appShellSource';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

function walk(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) return walk(rel);
    return /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
  });
}

const sample = { id: 'cycle-1', title: 'چرخه ۱ (نمونه) — x' };
const real = { id: 'cycle-real', title: 'چرخه من' };

describe('M4-1 sample detection lives only in sampleData.ts (One Base)', () => {
  it('no other file hard-codes the sample id or title marker', () => {
    const offenders: string[] = [];
    for (const file of [...walk('src'), ...walk('shared'), ...walk('server')]) {
      if (file.endsWith(path.join('engine', 'sampleData.ts'))) continue;
      const src = stripComments(read(file));
      if (/['"`]cycle-1['"`]/.test(src) || src.includes('(نمونه)')) offenders.push(file);
    }
    assert.deepEqual(offenders, []);
  });
});

describe('M4-2 promise screen (ADR-027 §1, owner decisions 4 and 5)', () => {
  it('shows only without a real cycle and before a choice was made on it', () => {
    assert.equal(shouldShowPromiseScreen({ cycles: [], promiseSeen: false }), true);
    assert.equal(shouldShowPromiseScreen({ cycles: [sample], promiseSeen: false }), true);
    assert.equal(shouldShowPromiseScreen({ cycles: [sample], promiseSeen: true }), false);
    assert.equal(shouldShowPromiseScreen({ cycles: [sample, real], promiseSeen: false }), false);
    assert.equal(hasRealCycle([sample]), false);
    assert.equal(hasSampleCycle([sample]), true);
    assert.equal(promiseSeenStorageKey(null), 'bushido_onboarding_create_cycle_seen:guest');
  });

  it('the sentence in code is exactly the owner-approved text recorded in the decisions log', () => {
    assert.equal(PROMISE_SENTENCE_FA, 'یک معنا انتخاب کن، هر روز پنج عادتش را صادق ثبت کن، و اگر لغزیدی برگرد.');
    assert.ok(read('docs/decisions/owner-decisions.md').includes(PROMISE_SENTENCE_FA));
    assert.ok(read('docs/decisions/027-first-run-and-reset.md').includes(PROMISE_SENTENCE_FA));
  });

  it('the screen has exactly the two named actions; «sample» only when a sample exists', () => {
    const view = read('src/features/tour/OnboardingWelcomeView.tsx');
    assert.match(view, /PROMISE_SENTENCE_FA/);
    assert.match(view, /FIRST_RUN_COPY\.start/);
    assert.match(view, /canViewSample \? \(/);
    assert.equal(FIRST_RUN_COPY.start, 'شروع چرخه');
    assert.equal(FIRST_RUN_COPY.viewSample, 'اول نمونه را ببین');
    const wiring = read('src/app/useAppModalWiring.ts');
    assert.match(wiring, /shouldShowPromiseScreen\(/);
    assert.doesNotMatch(stripComments(wiring), /setTimeout\([\s\S]{0,80}setIsCreateCycleModalOpen\(true\)/, 'no surprise auto-open of the form');
  });
});

describe('M4-3 tour does not auto-open, including after the first real cycle', () => {
  it('pure gate', () => {
    assert.equal(shouldAutoOpenTour({ cycles: [sample], tourSeen: false }), false);
    assert.equal(shouldAutoOpenTour({ cycles: [], tourSeen: false }), false);
    assert.equal(shouldAutoOpenTour({ cycles: [sample, real], tourSeen: false }), false);
    assert.equal(shouldAutoOpenTour({ cycles: [real], tourSeen: true }), false);
  });

  it('wiring uses the gate instead of counting the sample', () => {
    const wiring = stripComments(read('src/app/useAppModalWiring.ts'));
    assert.match(wiring, /shouldAutoOpenTour\(/);
    assert.doesNotMatch(wiring, /!isTourSeen\([^)]*\)\s*&&\s*cycles\.length > 0/);
  });
});

describe('M4-4 sample is read-only with a fixed «شروع واقعی» bar', () => {
  it('no tick, note or failure layer on the sample', () => {
    const bf = read('src/features/battlefield/BattlefieldView.tsx');
    assert.match(bf, /const isLocked = isPeriodLocked \|\| isDemoCyclePreview;/);
    assert.match(bf, /!computed\.isStandard && computed\.l1Truth !== 'unlogged' && !isFuture && !isDemoCyclePreview/);
    assert.match(bf, /id="battlefield-daily-notes"[\s\S]{0,300}disabled=\{isLocked\}/, 'notes are locked too');
    assert.ok(!bf.includes('battlefield-demo-banner'), 'the dismissible banner is gone');
    assert.ok(!bf.includes('bushido_demo_banner_dismissed'));
    assert.equal(isSampleReadOnly(sample), true);
    assert.equal(isSampleReadOnly(real), false);
  });

  it('App refuses any log write into the sample (defense behind the view lock)', () => {
    const app = readAppShellSource();
    const i = app.indexOf('const handleUpdateLog = useCallback(async (incomingLog: DailyLog) => {');
    assert.ok(i > 0);
    assert.match(app.slice(i, i + 400), /isSampleReadOnly\(/);
  });

  it('the bar is on every tab, not dismissible, and opens create-cycle', () => {
    const shell = read('src/app/AppTabShell.tsx');
    assert.match(shell, /isSampleCycle\(currentCycle\)[\s\S]{0,80}<SampleModeBar onStartReal=\{onOpenCreateCycle\}/);
    const bar = read('src/features/tour/SampleModeBar.tsx');
    assert.ok(!/setDismiss|Dismissed|aria-label="بستن"/.test(stripComments(bar)));
    assert.equal(FIRST_RUN_COPY.sampleBar, 'این نمونه است');
    assert.equal(FIRST_RUN_COPY.sampleBarAction, 'شروع واقعی');
  });

  it('goal habits are the user\'s own data: their panel locks only the future (docs/reference/09 D2)', () => {
    const bf = read('src/features/battlefield/BattlefieldView.tsx');
    assert.match(bf, /isLocked=\{isFuture\}/);
    assert.doesNotMatch(bf, /today=\{logicalToday\}\s*isLocked=\{isPeriodLocked\}/);
  });
});

describe('M4-5 create-cycle: minimal form, draft survives close / sign-in / rollback', () => {
  const store: Record<string, string> = {};
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    (globalThis as any).window = (globalThis as any).window || {};
    (globalThis as any).window.localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = String(v); },
      removeItem: (k: string) => { delete store[k]; },
    };
    (globalThis as any).localStorage = (globalThis as any).window.localStorage;
  });

  it('draft round-trips per owner and clears', () => {
    writeCreateCycleDraft('u1', {
      lengthDays: 90, title: null, startDate: null, targetTheme: 'M4-DRAFT-MEANING-4471',
      customHabitTitle: 'مدیتیشن', customHabitSubtitle: '', customHabitBankId: null,
    });
    assert.equal(readCreateCycleDraft('u1')?.targetTheme, 'M4-DRAFT-MEANING-4471');
    assert.equal(readCreateCycleDraft('u2'), null, 'scoped per owner');
    clearCreateCycleDraft('u1');
    assert.equal(readCreateCycleDraft('u1'), null);
    assert.equal(createCycleDraftKey(null), 'bushido_create_cycle_draft:guest');
  });

  it('an empty draft is not stored', () => {
    const empty = { targetTheme: '  ', customHabitTitle: '', customHabitSubtitle: '', customHabitBankId: null };
    assert.equal(isCreateCycleDraftEmpty(empty), true);
    writeCreateCycleDraft('u1', empty);
    assert.equal(readCreateCycleDraft('u1'), null);
  });

  it('form restores the draft on open, persists edits, and only a created cycle clears it', () => {
    const modal = read('src/features/cycles/CreateCycleModal.tsx');
    assert.match(modal, /readCreateCycleDraft\(draftOwnerId\)/);
    assert.match(modal, /writeCreateCycleDraft\(draftOwnerId,/);
    assert.ok(!modal.includes('clearCreateCycleDraft'), 'closing the form must not drop the draft');
    const app = readAppShellSource();
    assert.match(app, /clearCreateCycleDraft\(draftOwner\)/);
    const rollback = app.slice(app.indexOf('const doRollback = () => {'));
    assert.match(rollback.slice(0, 400), /writeCreateCycleDraft\(draftOwner,/);
  });

  it('primary button is disabled only when the meaning is completely empty', () => {
    const modal = read('src/features/cycles/CreateCycleModal.tsx');
    assert.match(modal, /disabled=\{targetTheme\.trim\(\)\.length === 0\}/);
  });

  it('title and dates are shown under «جزئیات», after meaning and the fifth habit', () => {
    const modal = read('src/features/cycles/CreateCycleModal.tsx');
    const iMeaning = modal.indexOf('id="create-cycle-theme-input"');
    const iHabit = modal.indexOf('<CustomHabitFields');
    const iDetails = modal.indexOf('id="create-cycle-details-panel"');
    const iTitle = modal.indexOf('id="create-cycle-title-input"');
    const iStart = modal.indexOf('id="create-cycle-start-date-input"');
    assert.ok(iMeaning > 0 && iHabit > iMeaning && iDetails > iHabit && iTitle > iDetails && iStart > iDetails);
    assert.match(modal, /setDetailsOpen\(true\);\s*setTimeout\(\(\) => \{\s*startDateInputRef/, 'overlap error opens details');
  });
});

describe('M4-6 no auth wall before first value', () => {
  it('first-run surfaces never open sign-in', () => {
    for (const rel of [
      'src/features/tour/OnboardingWelcomeView.tsx',
      'src/features/tour/SampleModeBar.tsx',
      'src/features/cycles/CreateCycleModal.tsx',
      'src/app/useAppModalWiring.ts',
    ]) {
      const src = stripComments(read(rel));
      assert.ok(!/setIsAuthModalOpen\(true\)|openAuthModal\(/.test(src), `${rel} opens auth`);
    }
  });
});

describe('M4-7 no dead end without an active cycle', () => {
  it('empty state always offers «شروع چرخه»; no second name for the cycle anywhere', () => {
    const empty = read('src/features/cycles/CompactEmptyCycleState.tsx');
    assert.match(empty, /buttonText = 'شروع چرخه'/);
    const offenders = [...walk('src'), ...walk('shared')].filter((f) => read(f).includes('عهدنامه'));
    assert.deepEqual(offenders, []);
  });
});

describe('M4-8 reset (ADR-027 §5, owner decisions 7 and 8)', () => {
  it('confirmation names the exact effect, what stays, and that it cannot be undone', () => {
    assert.match(RESET_EFFECT_COPY.signedIn, /سرور و این دستگاه/);
    assert.match(RESET_EFFECT_COPY.signedIn, /حساب، اشتراک/);
    assert.match(RESET_EFFECT_COPY.guest, /این دستگاه/);
    assert.match(RESET_EFFECT_COPY.irreversible, /بازگرداندن/);
    const modal = read('src/features/cycles/ResetConfirmationModal.tsx');
    assert.match(modal, /initialFocusRef=\{cancelButtonRef\}/);
    assert.ok(!/خروجی|JSON/.test(modal), 'no export offer: the export was removed (decision 8)');
  });

  it('client and server share one confirm phrase', () => {
    assert.equal(CLIENT_PHRASE, SERVER_PHRASE);
  });

  it('signed in: the device is cleared only after the server succeeded', () => {
    const hook = stripComments(read('src/app/useAppReset.ts'));
    const iOk = hook.indexOf('!res.ok');
    const iReturn = hook.indexOf('return;', iOk);
    const iLocal = hook.indexOf('resetAccountState(');
    assert.ok(iOk > 0 && iReturn > iOk && iLocal > iReturn);
    for (const token of ['clearInMemoryRecords()', 'clearCreateCycleDraft(', 'promiseSeenStorageKey(', 'reopenPromise()']) {
      assert.ok(hook.includes(token), `reset must also clear ${token}`);
    }
  });
});
