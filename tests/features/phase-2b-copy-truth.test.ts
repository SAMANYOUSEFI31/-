import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PLANS } from '../../shared/config/plans.js';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Phase 2B: shipped copy only claims what the product does', () => {
  it('plan copy never sells the core (ADR-040): logging, cycles, sync, history, export stay free', () => {
    const falseClaim = /خروجی|نامحدود|آرشیو|بایگانی|کالبدشکافی|مرور پایان چرخه|اولویت در امکانات|همگام|سینک|ابری|چرخه|ثبت پیشرفت/;
    for (const plan of PLANS) {
      for (const text of [plan.title, plan.titleFa, ...plan.features]) {
        assert.doesNotMatch(text, falseClaim, `${plan.id}: «${text}»`);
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
