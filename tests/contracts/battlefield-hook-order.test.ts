/**
 * The battlefield returns early while there is no season. A hook after that return runs only once a
 * season appears (first season created, state loaded after the first paint), React then counts more
 * hooks than before and the whole section fails to open.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

it('the battlefield calls every hook before its empty-season return', () => {
  const src = fs.readFileSync('src/features/battlefield/BattlefieldView.tsx', 'utf8');
  const guard = src.indexOf('if (!currentCycle || !metrics) {');
  assert.ok(guard > 0);
  assert.deepEqual(src.slice(guard).match(/\buse[A-Z]\w*\s*(<[^>\n]*>)?\(/g) ?? [], []);
});
