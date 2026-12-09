import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FOUNDATION_HABITS, resolveFoundationHabits } from '../../src/engine/bushidoCalculations.js';
import { getBootcampProgram } from '../../src/features/bootcamp/content/guide21.js';
import { PLANS } from '../../src/config/plans.js';

describe('Custom habit (5th foundation slot)', () => {
  it('keeps default hardTask labels when cycle has no custom habit', () => {
    const habits = resolveFoundationHabits(null);
    const hard = habits.find((h) => h.key === 'hardTask');
    assert.equal(hard?.titleFa, 'عادت پنجم');
    assert.equal(habits.length, FOUNDATION_HABITS.length);
  });

  it('uses guide10-aligned names for the four shared habits', () => {
    const titles = FOUNDATION_HABITS.map((h) => h.titleFa);
    assert.deepEqual(titles.slice(0, 4), ['تنظیم خواب', 'ورزش روزانه', 'مطالعه', 'ژورنال‌نویسی']);
  });

  it('overrides hardTask labels from cycle custom habit fields', () => {
    const habits = resolveFoundationHabits({
      customHabitTitle: 'مدیتیشن صبح',
      customHabitSubtitle: '۱۰ دقیقه نشسته',
    });
    const hard = habits.find((h) => h.key === 'hardTask');
    assert.equal(hard?.titleFa, 'مدیتیشن صبح');
    assert.equal(hard?.subtitleFa, '۱۰ دقیقه نشسته');
    assert.ok(habits.every((h) => h.key !== 'hardTask' || h.titleFa === 'مدیتیشن صبح'));
  });
});

describe('Digital product identity vs Telegram bootcamp length', () => {
  it('exposes data-driven lesson count without 21-day marketing title', () => {
    const program = getBootcampProgram();
    assert.equal(program.durationDays, program.days.length);
    assert.doesNotMatch(program.title, /۲۱/);
    assert.match(program.subtitle, /ماهانه/);
  });

  it('monthly plan copy is not hard-locked to a 21-day bootcamp identity', () => {
    const monthly = PLANS.find((p) => p.id === 'bootcamp_monthly');
    assert.ok(monthly);
    assert.doesNotMatch(monthly!.titleFa, /۲۱/);
    assert.equal(monthly!.durationDays, 30);
  });
});
