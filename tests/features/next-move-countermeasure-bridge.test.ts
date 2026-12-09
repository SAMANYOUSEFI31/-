import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('NextMove → countermeasure bridge', () => {
  const battlefieldPath = path.resolve(
    process.cwd(),
    'src/features/battlefield/BattlefieldView.tsx'
  );
  const source = fs.readFileSync(battlefieldPath, 'utf8');

  it('writes accepted next move into countermeasure when that field is empty', () => {
    assert.match(source, /NextMoveCard/);
    assert.match(source, /existingCountermeasure/);
    assert.match(source, /countermeasure: existingCountermeasure \|\| move/);
  });

  it('does not overwrite an existing countermeasure with the next-move accept path', () => {
    assert.match(
      source,
      /const existingCountermeasure = \(activeLog\.countermeasure \|\| ''\)\.trim\(\)/
    );
  });
});
