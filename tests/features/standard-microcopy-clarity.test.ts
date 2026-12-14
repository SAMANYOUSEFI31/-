import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Battlefield standard microcopy clarity', () => {
  const battlefieldPath = path.resolve(
    process.cwd(),
    'src/features/battlefield/BattlefieldView.tsx'
  );
  const source = fs.readFileSync(battlefieldPath, 'utf8');

  // ADR-030 §8: the explanation lives in an info tip beside the heading, not a permanent paragraph.
  it('explains that five foundations equal a standard day near the habit list', () => {
    assert.match(source, /<InfoTip label="دربارهٔ روز استاندارد">/);
    assert.match(source, /battlefield-foundation-standard-helper/);
    assert.match(source, /هر پنج پایه انجام شود = روز استاندارد/);
  });

  it('explains mastery as foundations plus special mission without making mission mandatory', () => {
    assert.match(source, /battlefield-special-mission-helper/);
    assert.match(source, /کمال تعهد/);
    // P1 glossary: one spelling «ماموریت» across the product.
    assert.match(source, /ماموریت اجباری نیست/);
  });
});
