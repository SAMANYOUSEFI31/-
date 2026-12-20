import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Battlefield decompose (PR12)', () => {
  const root = process.cwd();
  const components = [
    'BattlefieldDayNavigator',
    'BattlefieldHabitCard',
    'BattlefieldCoachBanner',
    'BattlefieldScoreHeader',
  ];

  it('BattlefieldView composes day navigator, habit card, coach banner, and score header', () => {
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
    assert.doesNotMatch(shell, /id="battlefield-date-navigator"/);
    assert.doesNotMatch(shell, /id="battlefield-score-gauge"/);
  });

  it('keeps tour landmark ids across the composed shell, with no special-mission card', () => {
    const files = [
      'src/features/battlefield/BattlefieldView.tsx',
      ...components.map((name) => `src/features/battlefield/components/${name}.tsx`),
    ].map((rel) => fs.readFileSync(path.join(root, rel), 'utf8'));
    const shell = files.join('\n');
    assert.match(shell, /id="battlefield-foundation-section"/);
    assert.match(shell, /id="battlefield-score-card"/);
    assert.doesNotMatch(shell, /id="battlefield-special-mission-card"/);
    assert.match(shell, /id="battlefield-coach-commentary"/);
  });
});
