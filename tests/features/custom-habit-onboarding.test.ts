import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  FIFTH_HABIT_DEFAULT_TITLE_FA,
  validateCustomHabitTitle,
} from '../../src/features/habits/customHabitDefaults.js';

describe('Custom habit onboarding UX contracts', () => {
  it('rejects titles that collide with the four shared habits', () => {
    assert.equal(validateCustomHabitTitle('تنظیم خواب')?.includes('چهار عادت'), true);
    assert.equal(validateCustomHabitTitle('مدیتیشن صبح'), null);
    assert.equal(validateCustomHabitTitle(''), null);
  });

  it('keeps default fifth-habit label stable', () => {
    assert.equal(FIFTH_HABIT_DEFAULT_TITLE_FA, 'عادت پنجم');
  });

  it('wires create-cycle + battlefield prompt + App first-entry open', () => {
    const createModal = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/cycles/CreateCycleModal.tsx'),
      'utf-8'
    );
    const appShell = [
      fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8'),
      fs.readFileSync(path.resolve(process.cwd(), 'src/app/useAppModalWiring.ts'), 'utf-8'),
      // M4: the onboarding key moved into the first-run One Base (ADR-027 §1).
      fs.readFileSync(path.resolve(process.cwd(), 'shared/engine/firstRun.ts'), 'utf-8'),
    ].join('\n');
    const battlefield = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/battlefield/BattlefieldView.tsx'),
      'utf-8'
    );

    assert.ok(createModal.includes('CustomHabitFields'));
    assert.ok(createModal.includes('عادت پنجم'));
    assert.ok(appShell.includes('bushido_onboarding_create_cycle_seen'));
    assert.ok(battlefield.includes('CustomHabitPrompt'));
  });
});

