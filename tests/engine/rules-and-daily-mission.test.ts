import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUSHIDO_SYSTEM_RULES,
  BUSHIDO_DAILY_MISSION_GUIDE,
  BUSHIDO_HABITS_PHILOSOPHY
} from '../../src/data/moreTabData';

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');

describe('Discipline rules and «مأموریت امروز» (ADR-038)', () => {
  it('1. BUSHIDO_SYSTEM_RULES defines the 3 discipline laws on four pillars, without day-freeze or score', () => {
    assert.strictEqual(BUSHIDO_SYSTEM_RULES.length, 3);

    const standardDay = BUSHIDO_SYSTEM_RULES.find(r => r.id === 'standard-day');
    assert.ok(standardDay, 'standard-day rule should exist');
    assert.strictEqual(standardDay?.badge, '۴ از ۴ پایه');
    assert.strictEqual(standardDay?.intent, 'success');

    const masteryDay = BUSHIDO_SYSTEM_RULES.find(r => r.id === 'mastery-day');
    assert.ok(masteryDay, 'mastery-day rule should exist');
    assert.strictEqual(masteryDay?.badge, 'روز پیشرو');
    assert.strictEqual(masteryDay?.intent, 'reward');
    assert.ok(masteryDay?.description.includes('مأموریت امروز'));

    const debt = BUSHIDO_SYSTEM_RULES.find(r => r.id === 'incomplete-autopsy');
    assert.ok(debt, 'incomplete-autopsy rule should exist');
    assert.strictEqual(debt?.badge, 'مواجهه');
    assert.strictEqual(debt?.intent, 'danger');

    assert.equal(BUSHIDO_SYSTEM_RULES.find(r => r.id === 'emergency-freeze'), undefined);
    for (const rule of BUSHIDO_SYSTEM_RULES) {
      assert.doesNotMatch(`${rule.badge} ${rule.description}`, /از ۱۰|امتیاز|ماموریت ویژه|عادت پنجم/);
    }
  });

  it('2. the habit philosophy lists exactly the four fixed pillars', () => {
    assert.strictEqual(BUSHIDO_HABITS_PHILOSOPHY.length, 4);
  });

  it('3. BUSHIDO_DAILY_MISSION_GUIDE ties the mission to a goal habit due today; a pick alone is not a report', () => {
    assert.ok(BUSHIDO_DAILY_MISSION_GUIDE.title.includes('مأموریت امروز'));
    assert.ok(BUSHIDO_DAILY_MISSION_GUIDE.howItWorks.includes('عادت هدف'));
    assert.ok(BUSHIDO_DAILY_MISSION_GUIDE.howItWorks.includes('روز پیشرو'));
    assert.ok(BUSHIDO_DAILY_MISSION_GUIDE.criteria.includes('انتخاب مأموریت به‌تنهایی ثبت روز نیست'));
    assert.ok(BUSHIDO_DAILY_MISSION_GUIDE.tacticalTip.length > 20);
  });

  it('4. the profile guide and the rules modal render the shared rules and mission guide', () => {
    const profile = [
      read('src/features/profile/ProfileSettingsView.tsx'),
      read('src/features/profile/components/ProfileHabitsSection.tsx'),
    ].join('\n');
    assert.ok(profile.includes('guide-daily-mission-card'));
    assert.ok(profile.includes('guide-discipline-laws-card'));
    assert.ok(profile.includes('BUSHIDO_SYSTEM_RULES'));
    assert.ok(profile.includes('BUSHIDO_DAILY_MISSION_GUIDE'));

    const modal = read('src/features/court/DisciplineRulesModal.tsx');
    assert.ok(modal.includes('BUSHIDO_SYSTEM_RULES'));
    assert.ok(modal.includes('BUSHIDO_DAILY_MISSION_GUIDE'));
  });

  it('5. Battlefield keeps the cycle meaning line and has no separate special-mission tick', () => {
    const content = readBattlefieldSource();
    assert.ok(content.includes('currentCycle.targetTheme'));
    assert.doesNotMatch(content, /special-mission|specialMission|toggleSpecialMission/);
  });

  it('6. CreateCycleModal asks for meaning and one optional season mission (ADR-041 §3)', () => {
    const content = read('src/features/cycles/CreateCycleModal.tsx');
    assert.ok(content.includes('معنا یا چرایی فصل'));
    // ADR-041 §3 replaced «مأموریت هر روز از عادت‌های هدف می‌آید»: the mission is written right here.
    assert.ok(content.includes('معنا چرایی این فصل است؛ مأموریت، کار هر روزش.'));
    assert.ok(content.includes('مأموریت این فصل (اختیاری)'));
    assert.doesNotMatch(content, /CustomHabitFields|عادت پنجم|ماموریت ویژه/);
  });
});
