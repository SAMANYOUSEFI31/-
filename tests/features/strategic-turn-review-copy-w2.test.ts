import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GOAL_END_REVIEW_COPY,
  STRATEGIC_TURN_BANNED_FRAGMENTS,
  STRATEGIC_TURN_FRAMING_FA,
  STRATEGIC_TURN_OPTIONS,
  STRATEGIC_TURN_OPTIONS_ORDERED,
  WEEKLY_REVIEW_COPY,
} from '../../shared/config/reviewStrategicTurnCopy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('PR-W2 strategic turn review copy', () => {
  it('centralizes ادامه / تنظیم مسیر / پایان with one-line explanations', () => {
    assert.equal(STRATEGIC_TURN_OPTIONS.continue.labelFa, 'ادامه');
    assert.equal(STRATEGIC_TURN_OPTIONS.adjust.labelFa, 'تنظیم مسیر');
    assert.equal(STRATEGIC_TURN_OPTIONS.end.labelFa, 'پایان');
    assert.equal(STRATEGIC_TURN_OPTIONS_ORDERED.length, 3);
    for (const opt of STRATEGIC_TURN_OPTIONS_ORDERED) {
      assert.ok(opt.explanationFa.trim().length > 0, `${opt.id} needs explanation`);
      assert.ok(!opt.explanationFa.includes('\n'), `${opt.id} explanation must be one line`);
    }
    assert.match(STRATEGIC_TURN_FRAMING_FA, /تصمیم مسیر/);
    assert.match(STRATEGIC_TURN_FRAMING_FA, /ادامه/);
    assert.match(STRATEGIC_TURN_FRAMING_FA, /تنظیم/);
    assert.match(STRATEGIC_TURN_FRAMING_FA, /پایان/);
  });

  it('keeps strategic-turn copy free of guilt / shame fragments', () => {
    const blobs = [
      STRATEGIC_TURN_FRAMING_FA,
      ...STRATEGIC_TURN_OPTIONS_ORDERED.map((o) => `${o.labelFa}\n${o.explanationFa}`),
      WEEKLY_REVIEW_COPY.framingFa,
      WEEKLY_REVIEW_COPY.continue.explanationFa,
      WEEKLY_REVIEW_COPY.adjust.explanationFa,
      WEEKLY_REVIEW_COPY.end.explanationFa,
      GOAL_END_REVIEW_COPY.framingFa,
      GOAL_END_REVIEW_COPY.continue.explanationFa,
      GOAL_END_REVIEW_COPY.adjust.explanationFa,
      GOAL_END_REVIEW_COPY.end.explanationFa,
      GOAL_END_REVIEW_COPY.complete.explanationFa,
    ].join('\n');

    for (const frag of STRATEGIC_TURN_BANNED_FRAGMENTS) {
      assert.equal(
        blobs.includes(frag),
        false,
        `strategic-turn copy must not include «${frag}»`
      );
    }
  });

  // M3: weekly «پایان» is back; it opens the early-end confirmation (ADR-023 §4),
  // and the weekly stop is stored only after the early end is confirmed (useAppCycleEnd).
  it('WeeklyReviewCard consumes centralized copy and wires پایان to the early end', () => {
    const card = readSrc('src/features/reviews/WeeklyReviewCard.tsx');
    const battlefield = readBattlefieldSource();
    const app = readSrc('src/app/useAppCycleEnd.ts');
    assert.match(card, /WEEKLY_REVIEW_COPY/);
    assert.match(card, /reviewStrategicTurnCopy/);
    assert.match(card, /onEnd/);
    assert.match(card, /copy\.continue\.labelFa/);
    assert.match(card, /copy\.adjust\.labelFa/);
    assert.match(card, /copy\.end\.labelFa/);
    assert.doesNotMatch(card, /ادامه با همین/);
    assert.doesNotMatch(card, /بازتنظیم فصل/);
    assert.doesNotMatch(card, /بعداً مرور کن/);
    assert.match(battlefield, /onEnd=/);
    assert.match(app, /decision: 'stop'/);
    assert.match(card, /review_shown/);
    assert.match(card, /scope: 'weekly'/);
  });

  it('GoalEndReviewCard maps stop → پایان via centralized copy', () => {
    const card = readSrc('src/features/goals/GoalEndReviewCard.tsx');
    assert.match(card, /GOAL_END_REVIEW_COPY/);
    assert.match(card, /copy\.end\.labelFa/);
    assert.match(card, /onDecide\('stop'/);
    assert.match(card, /copy\.continue\.labelFa/);
    assert.match(card, /copy\.adjust\.labelFa/);
    assert.doesNotMatch(card, /توقف هدف/);
    assert.doesNotMatch(card, /بازتنظیم هدف/);
    assert.doesNotMatch(card, /ادامه با بازهٔ تازه/);
    assert.doesNotMatch(card, /اعلام تمام‌شدن/);
    assert.equal(GOAL_END_REVIEW_COPY.end.labelFa, 'پایان');
    assert.equal(GOAL_END_REVIEW_COPY.complete.labelFa, 'تمام شد');
  });

  it('does not alter reviewEngine decision math', () => {
    const engine = readSrc('shared/engine/reviewEngine.ts');
    assert.match(engine, /decision !== 'later'/);
    assert.doesNotMatch(engine, /reviewStrategicTurnCopy/);
  });
});
