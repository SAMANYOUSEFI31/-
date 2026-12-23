import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INTENTION_TEMPLATE_BANK_ID,
  HABIT_BANK,
  getHabitBankItem,
} from '../../shared/data/habitBank.js';
import {
  formatImplementationIntention,
  hasAnyIntention,
  normalizeIntentionSlots,
  INTENTION_EXAMPLE_FA,
  INTENTION_FIELD_MAX,
} from '../../src/features/goals/implementationIntention.js';
import { createGoal, createGoalHabit } from '../../server/db/goals.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('PR-W1 implementation intention', () => {
  it('formats full and partial slots without guilt copy', () => {
    assert.equal(
      formatImplementationIntention({
        intentionCue: 'پشت میز نشستی',
        intentionAction: 'تایمر را بزن',
        intentionObstacle: 'پیام آمد',
        intentionFallback: 'یک دقیقه فایل را باز کن',
      }),
      'اگر پشت میز نشستی آنگاه تایمر را بزن؛ و اگر پیام آمد آنگاه یک دقیقه فایل را باز کن'
    );
    assert.equal(
      formatImplementationIntention({
        intentionCue: 'صبح شد',
        intentionAction: 'آب بنوش',
      }),
      'اگر صبح شد آنگاه آب بنوش'
    );
    assert.equal(formatImplementationIntention({}), null);
    assert.equal(hasAnyIntention({ intentionCue: '  ' }), false);
    assert.match(INTENTION_EXAMPLE_FA, /مثال:/);
    assert.ok(!INTENTION_EXAMPLE_FA.includes('شکست'));
  });

  it('normalizes and truncates slots', () => {
    const long = 'x'.repeat(INTENTION_FIELD_MAX + 20);
    const normalized = normalizeIntentionSlots({
      intentionCue: `  ${long}  `,
      intentionAction: '',
      intentionObstacle: null,
      intentionFallback: '  جایگزین  ',
    });
    assert.equal(normalized.intentionCue?.length, INTENTION_FIELD_MAX);
    assert.equal(normalized.intentionAction, null);
    assert.equal(normalized.intentionObstacle, null);
    assert.equal(normalized.intentionFallback, 'جایگزین');
  });

  it('habit bank ships one full if-then template, and a replacement on every «leave it out» step', () => {
    const template = getHabitBankItem(INTENTION_TEMPLATE_BANK_ID);
    assert.ok(template);
    assert.equal(template?.dimension, 'work');
    assert.ok(hasAnyIntention(template!));
    const withIntention = HABIT_BANK.filter((i) => hasAnyIntention(i));
    // ADR-052 §1: «if X, don't» plans can backfire, so these say what to do instead.
    const replacements = ['no_sugary_drinks', 'wait_24h', 'screen_off_hour', 'phone_free_morning'];
    assert.deepEqual(withIntention.map((i) => i.id).sort(), [INTENTION_TEMPLATE_BANK_ID, ...replacements].sort());
    for (const id of replacements) {
      const item = getHabitBankItem(id)!;
      assert.ok(item.intentionCue && item.intentionAction, id);
      assert.doesNotMatch(item.intentionAction, /(^|\s)ن(کن|خور|خر|زن|گیر)/, id);
    }
  });

  it('memory createGoalHabit persists optional intention; omitted slots stay null', async () => {
    const userId = `w1-user-${Date.now()}`;
    const goal = await createGoal(userId, {
      title: 'هدف تست قصد اجرا',
      startDate: '2026-12-01',
      endDate: '2026-12-30',
    });
    const withSlots = await createGoalHabit(userId, goal.id, {
      title: 'عادت با قصد',
      intentionCue: 'محرک',
      intentionAction: 'اقدام',
      intentionObstacle: 'مانع',
      intentionFallback: 'جایگزین',
    });
    assert.equal(withSlots.intentionCue, 'محرک');
    assert.equal(withSlots.intentionAction, 'اقدام');
    assert.equal(withSlots.intentionObstacle, 'مانع');
    assert.equal(withSlots.intentionFallback, 'جایگزین');

    const withoutSlots = await createGoalHabit(userId, goal.id, { title: 'عادت بدون قصد' });
    assert.equal(withoutSlots.intentionCue, null);
    assert.equal(withoutSlots.intentionAction, null);
    assert.equal(withoutSlots.intentionObstacle, null);
    assert.equal(withoutSlots.intentionFallback, null);

    const fromBank = await createGoalHabit(userId, goal.id, {
      bankItemId: INTENTION_TEMPLATE_BANK_ID,
    });
    assert.ok(fromBank.intentionCue);
    assert.ok(fromBank.intentionAction);
  });

  it('Battlefield / GoalsTodayBlock do not render intention fields', () => {
    const todayBlock = fs.readFileSync(
      path.join(root, 'src/features/goals/GoalsTodayBlock.tsx'),
      'utf8'
    );
    const battlefieldHabit = fs.readFileSync(
      path.join(root, 'src/features/battlefield/components/PillarTiles.tsx'),
      'utf8'
    );
    assert.doesNotMatch(todayBlock, /intentionCue|قصد اجرا|ImplementationIntention/);
    assert.doesNotMatch(battlefieldHabit, /intentionCue|قصد اجرا|ImplementationIntention/);
    const createFlow = fs.readFileSync(
      path.join(root, 'src/features/goals/CreateGoalFlow.tsx'),
      'utf8'
    );
    const detail = fs.readFileSync(
      path.join(root, 'src/features/goals/GoalDetailView.tsx'),
      'utf8'
    );
    assert.match(createFlow, /ImplementationIntentionFields/);
    assert.match(detail, /ImplementationIntentionFields/);
  });

  it('schema + migration declare additive intention columns', () => {
    const schema = fs.readFileSync(path.join(root, 'prisma/schema.prisma'), 'utf8');
    assert.match(schema, /intentionCue\s+String\?/);
    assert.match(schema, /intentionAction\s+String\?/);
    assert.match(schema, /intentionObstacle\s+String\?/);
    assert.match(schema, /intentionFallback\s+String\?/);
    const sql = fs.readFileSync(
      path.join(
        root,
        'prisma/migrations/20261210_w1_habit_implementation_intention/migration.sql'
      ),
      'utf8'
    );
    assert.match(sql, /intentionCue/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS/);
  });
});
