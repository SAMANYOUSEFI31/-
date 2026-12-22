import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * ADR-042 §1 (supersedes docs/reference/09 D8 «only the day note»): accepting a next move writes
 * only `returnMove` on today's row, so the note stays the user's own text. `countermeasure` is an
 * autopsy field; writing it made today «مرورشده» while it was still in progress (ADR-023 §1).
 */
describe('NextMove accept writes only the return move', () => {
  const battlefieldPath = path.resolve(process.cwd(), 'src/features/battlefield/BattlefieldView.tsx');
  const source = fs.readFileSync(battlefieldPath, 'utf8');
  const start = source.indexOf('<NextMoveCard');
  const block = source.slice(start, source.indexOf('/>', start));

  it('writes the move on the row and leaves the note alone', () => {
    assert.ok(start > 0);
    assert.match(block, /returnMove: move/);
    assert.doesNotMatch(block, /notes:/);
  });

  it('never writes an autopsy field (countermeasure) into today', () => {
    assert.doesNotMatch(block, /countermeasure:/);
  });
});
