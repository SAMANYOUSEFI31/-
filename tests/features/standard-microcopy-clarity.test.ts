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
  it('explains that four pillars equal a standard day near the habit list', () => {
    assert.match(source, /<InfoTip label="دربارهٔ روز استاندارد">/);
    assert.match(source, /battlefield-foundation-standard-helper/);
    assert.match(source, /هر \{toPersianDigits\(PILLAR_COUNT\)\} پایه انجام شود = روز استاندارد/);
  });

  it('explains «روز پیشرو» as a standard day plus today\'s mission, with no separate mission tick', () => {
    assert.match(source, /با انجام مأموریت امروز، روز پیشرو/);
    assert.doesNotMatch(source, /battlefield-special-mission|کمال تعهد|ماموریت اجباری نیست/);
  });
});
