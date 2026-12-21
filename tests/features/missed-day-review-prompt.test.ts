import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildMissedDayReviewFingerprint,
  getMissedDayReviewDismissalStorageKey,
  isMissedDayReviewDismissed,
  rememberMissedDayReviewDismissal,
  clearMissedDayReviewDismissal,
  MISSED_DAY_REVIEW_DISMISSAL_PREFIX,
} from '../../src/features/autopsy/missedDayReviewDismissal.js';

describe('Missed-day optional review prompt', () => {
  const memory = new Map<string, string>();

  beforeEach(() => {
    memory.clear();
    const localStorageMock = {
      getItem: (key: string) => (memory.has(key) ? memory.get(key)! : null),
      setItem: (key: string, value: string) => {
        memory.set(key, String(value));
      },
      removeItem: (key: string) => {
        memory.delete(key);
      },
    };
    (globalThis as any).localStorage = localStorageMock;
    (globalThis as any).window = { localStorage: localStorageMock };
  });

  afterEach(() => {
    delete (globalThis as any).localStorage;
    delete (globalThis as any).window;
  });

  it('builds a stable fingerprint from cycle, day, and sorted debt dates', () => {
    const a = buildMissedDayReviewFingerprint('cycle-1', '2026-09-05', ['2026-09-03', '2026-09-01']);
    const b = buildMissedDayReviewFingerprint('cycle-1', '2026-09-05', ['2026-09-01', '2026-09-03']);
    assert.equal(a, b);
    assert.equal(a, 'cycle-1|2026-09-05|2026-09-01,2026-09-03');
  });

  it('remembers dismissal only for the matching debt set and logical day', () => {
    const cycleId = 'cycle-alpha';
    const today = '2026-09-05';
    const debts = ['2026-09-01', '2026-09-02'];

    assert.equal(isMissedDayReviewDismissed(cycleId, today, debts), false);
    rememberMissedDayReviewDismissal(cycleId, today, debts);
    assert.equal(isMissedDayReviewDismissed(cycleId, today, debts), true);

    // New logical day → prompt can return
    assert.equal(isMissedDayReviewDismissed(cycleId, '2026-09-06', debts), false);

    // Debt set change → prompt can return
    assert.equal(
      isMissedDayReviewDismissed(cycleId, today, ['2026-09-01', '2026-09-02', '2026-09-03']),
      false
    );

    clearMissedDayReviewDismissal(cycleId);
    assert.equal(isMissedDayReviewDismissed(cycleId, today, debts), false);
    assert.ok(
      getMissedDayReviewDismissalStorageKey(cycleId).startsWith(MISSED_DAY_REVIEW_DISMISSAL_PREFIX)
    );
  });

  it('BattlefieldView uses calm review card and no longer hard-locks today on open debt', () => {
    const filePath = path.resolve('src/features/battlefield/BattlefieldView.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    assert.ok(content.includes('MissedDayReviewCard'), 'must render MissedDayReviewCard');
    assert.ok(content.includes('battlefield-missed-day-review-card') || content.includes('showMissedDayReview'));
    assert.equal(content.includes('battlefield-behavior-lock-banner'), false);
    assert.equal(content.includes('میدان نبرد قفل است'), false);
    assert.equal(content.includes('تا کالبدشکافی، ثبت امروز مجاز نیست'), false);
    assert.ok(
      // M4 (ADR-027 §2): the period lock is split out; the sample adds a read-only lock. Debt still never locks.
      // Owner wave 2026-12-15 item 5: a day before the cycle's start is locked too (a period lock).
      // ADR-039 (ت۷): a day after the cycle end stays writable until the cycle is archived.
      content.includes('const isPeriodLocked = isCycleArchived || isFuture || isBeforeCycleStart;') &&
        content.includes('const isLocked = isPeriodLocked || isDemoCyclePreview;'),
      'open debt must not lock habit toggles'
    );
  });

  it('MissedDayReviewCard copy stays optional and non-blocking', () => {
    const filePath = path.resolve('src/features/autopsy/MissedDayReviewCard.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    // Macro §3.5: the card is about yesterday only (onlyYesterday), so it may say «دیروز».
    // PRD 2.3: forgotten pillars are ticked in place; the review itself stays optional.
    assert.ok(content.includes('دیروز ناقص ماند'));
    assert.ok(content.includes('مرور اختیاری است'));
    assert.ok(content.includes('ثبت‌نشدن یعنی شکست نیست'));
    assert.doesNotMatch(content, /قفل|مجاز نیست/);
    // Dismissal is the DueCard X titled «بعداً» (owner decision 9), never a second text button.
    assert.ok(content.includes("title: 'بعداً'"));
    assert.doesNotMatch(content, />\s*بعداً\s*</);
    assert.ok(content.includes('id="battlefield-missed-day-review-card"'));
  });

  it('AutopsyModal primary actions stay skippable without lock language', () => {
    const filePath = path.resolve('src/features/autopsy/AutopsyModal.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    assert.ok(content.includes('بستن پرونده'));
    assert.equal(content.includes('بستن پرونده و رفع قفل'), false);
    // Owner decision 9: dismissals say «بعداً»; «فعلاً نه» belongs only to the cycle-end review.
    assert.ok(content.includes('بعداً'));
    assert.equal(content.includes('فعلاً نه'), false);
    assert.ok(content.includes('اختیاری است'));
  });
});
