import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PLANS } from '../../shared/config/plans.js';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Phase 2B: shipped copy only claims what the product does', () => {
  it('plan features never sell the core (ADR-004) or removed features (owner decision #8)', () => {
    // Core (cycles, reviews, archive, autopsy) is never gated; JSON export was removed.
    const falseClaim = /خروجی داده|نامحدود|آرشیو|بایگانی|کالبدشکافی|مرور پایان چرخه|اولویت در امکانات/;
    for (const plan of PLANS) {
      for (const feat of plan.features) {
        assert.doesNotMatch(feat, falseClaim, `${plan.id}: «${feat}»`);
      }
    }
  });

  it('support section does not point to the removed data export', () => {
    assert.doesNotMatch(read('src/features/profile/components/ProfileSupportSection.tsx'), /خروجی داده/);
  });

  it('autopsy engine keeps only the live function and uses glossary wording', () => {
    const src = read('shared/engine/deterministicSensei.ts');
    assert.doesNotMatch(src, /DeterministicCourtResult|getDeterministicSenseiAdvice/);
    assert.doesNotMatch(src, /کار سخت|نرخ انضباط/);
  });

  it('restore-verify log reads the unique-contract total from the contract list', () => {
    assert.doesNotMatch(read('scripts/restore-verify.ts'), /\/6 unique contracts/);
  });
});
