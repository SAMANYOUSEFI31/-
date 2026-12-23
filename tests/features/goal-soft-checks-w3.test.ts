import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GOAL_SOFT_CHECKS,
  GOAL_SOFT_CHECKS_BANNED_FRAGMENTS,
  GOAL_SOFT_CHECKS_FRAMING_FA,
  GOAL_SOFT_CHECKS_ORDERED,
  GOAL_SOFT_CHECKS_SECTION_LABEL_FA,
  createEmptyGoalSoftChecksState,
} from '../../shared/config/goalSoftChecksCopy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('PR-W3 goal soft checks', () => {
  it('centralizes three calm optional questions with hints', () => {
    assert.equal(GOAL_SOFT_CHECKS_ORDERED.length, 3);
    assert.equal(GOAL_SOFT_CHECKS.input_control.id, 'input_control');
    assert.equal(GOAL_SOFT_CHECKS.cycle_meaning.id, 'cycle_meaning');
    assert.equal(GOAL_SOFT_CHECKS.timeframe_clear.id, 'timeframe_clear');
    assert.match(GOAL_SOFT_CHECKS_FRAMING_FA, /اجباری نیست/);
    assert.match(GOAL_SOFT_CHECKS_SECTION_LABEL_FA, /اختیاری/);
    for (const check of GOAL_SOFT_CHECKS_ORDERED) {
      assert.ok(check.questionFa.trim().length > 0, `${check.id} needs question`);
      assert.ok(check.hintFa.trim().length > 0, `${check.id} needs hint`);
      assert.ok(!check.hintFa.includes('\n'), `${check.id} hint must be one line`);
    }
    assert.match(GOAL_SOFT_CHECKS.input_control.questionFa, /کنترل|ورودی/);
    assert.match(GOAL_SOFT_CHECKS.cycle_meaning.questionFa, /معنا|چرایی/);
    assert.match(GOAL_SOFT_CHECKS.timeframe_clear.questionFa, /بازه/);
  });

  it('keeps soft-check copy free of exam / shame / workbook jargon', () => {
    const blobs = [
      GOAL_SOFT_CHECKS_FRAMING_FA,
      GOAL_SOFT_CHECKS_SECTION_LABEL_FA,
      ...GOAL_SOFT_CHECKS_ORDERED.map((c) => `${c.questionFa}\n${c.hintFa}`),
    ].join('\n');

    for (const frag of GOAL_SOFT_CHECKS_BANNED_FRAGMENTS) {
      assert.equal(
        blobs.includes(frag),
        false,
        `soft-check copy must not include «${frag}»`
      );
    }
  });

  it('CreateGoalFlow mounts soft checks and never gates finish on them', () => {
    const flow = readSrc('src/features/goals/CreateGoalFlow.tsx');
    const softUi = readSrc('src/features/goals/GoalSoftChecks.tsx');
    assert.match(flow, /GoalSoftChecks/);
    assert.match(flow, /goalSoftChecksCopy/);
    assert.match(flow, /createEmptyGoalSoftChecksState/);
    assert.match(flow, /softChecks/);
    assert.match(softUi, /role="checkbox"/);
    assert.match(softUi, /GOAL_SOFT_CHECKS_ORDERED/);
    // finish path must not require softChecks
    assert.match(flow, /const finish = \(\) => \{[\s\S]*?onSubmit\(\{/);
    const finishBlock = flow.match(/const finish = \(\) => \{[\s\S]*?\};\n/)?.[0] ?? '';
    assert.ok(finishBlock.length > 0, 'finish handler present');
    assert.doesNotMatch(finishBlock, /softChecks/);
    // continue / submit disabled only by title minimum, not soft checks
    assert.match(flow, /disabled=\{title\.trim\(\)\.length < 2\}/);
    assert.doesNotMatch(flow, /disabled=\{[^}]*softChecks/);
  });

  it('stays off Battlefield and GoalsTodayBlock', () => {
    const battlefield = readBattlefieldSource();
    const today = readSrc('src/features/goals/GoalsTodayBlock.tsx');
    assert.doesNotMatch(battlefield, /GoalSoftChecks|goalSoftChecksCopy/);
    assert.doesNotMatch(today, /GoalSoftChecks|goalSoftChecksCopy/);
  });

  it('empty state starts unchecked and has no schema persistence hooks', () => {
    const empty = createEmptyGoalSoftChecksState();
    assert.equal(empty.input_control, false);
    assert.equal(empty.cycle_meaning, false);
    assert.equal(empty.timeframe_clear, false);

    const adr = readSrc('docs/decisions/022-goal-soft-checks.md');
    assert.match(adr, /بدون.*Prisma|بدون.*فیلد Goal|جلسه/);
    assert.match(adr, /ط۳|PR-W3/);

    const schema = readSrc('prisma/schema.prisma');
    assert.doesNotMatch(schema, /softCheck|input_control|timeframe_clear/);
  });
});
