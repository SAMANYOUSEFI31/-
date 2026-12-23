import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * PR12 split the Battlefield shell into feature components; ADR-039 replaced the score header,
 * coach banner and habit cards with the day status panel and the pillar check tiles built on
 * design-system roles. F7 moved the due slot, the note, the day review and the swipe out of the view.
 */
describe('Battlefield decompose (PR12 → ADR-039)', () => {
  const root = process.cwd();
  const components = [
    'BattlefieldDayNavigator',
    'BattlefieldDueSlot',
    'DayNote',
    'DayReviewCard',
    'DayStatusHero',
    'PillarTiles',
  ];

  it('BattlefieldView composes day navigator, day status panel and pillar tiles', () => {
    const shell = fs.readFileSync(
      path.join(root, 'src/features/battlefield/BattlefieldView.tsx'),
      'utf8'
    );
    for (const name of components) {
      assert.match(shell, new RegExp(`from '\\./components/${name}'`));
      assert.match(shell, new RegExp(`<${name}[\\s\\S]*?/>`));
      assert.ok(
        fs.existsSync(path.join(root, `src/features/battlefield/components/${name}.tsx`)),
        `${name}.tsx should exist`
      );
    }
    for (const gone of ['BattlefieldHabitCard', 'BattlefieldCoachBanner', 'BattlefieldScoreHeader']) {
      assert.ok(
        !fs.existsSync(path.join(root, `src/features/battlefield/components/${gone}.tsx`)),
        `${gone}.tsx was replaced by a design-system role`
      );
    }
    assert.doesNotMatch(shell, /id="battlefield-date-navigator"/);
    assert.doesNotMatch(shell, /id="battlefield-score-gauge"/);
  });

  it('due data, note state and swipe live in their hooks, so the view stays readable', () => {
    const view = fs.readFileSync(path.join(root, 'src/features/battlefield/BattlefieldView.tsx'), 'utf8');
    for (const hook of ['useBattlefieldDue', 'useDayNote', 'useDaySwipe']) {
      assert.match(view, new RegExp(`from '\\./${hook}'`));
    }
    const lines = view.split('\n').length;
    assert.ok(lines < 900, `BattlefieldView.tsx has ${lines} lines; move the new part beside it`);
  });

  it('keeps tour landmark ids across the composed shell, with no special-mission card', () => {
    const files = [
      'src/features/battlefield/BattlefieldView.tsx',
      ...components.map((name) => `src/features/battlefield/components/${name}.tsx`),
    ].map((rel) => fs.readFileSync(path.join(root, rel), 'utf8'));
    const shell = files.join('\n');
    assert.match(shell, /id="battlefield-foundation-section"/);
    assert.match(shell, /id="battlefield-day-status"/);
    assert.doesNotMatch(shell, /id="battlefield-special-mission-card"/);
    assert.match(shell, /id="battlefield-coach-commentary"/);
  });
});
