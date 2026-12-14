import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * docs/reference/09 D8 (supersedes the old «NextMove → countermeasure» bridge):
 * accepting a next move writes only today's note. `countermeasure` is an autopsy field;
 * writing it made today «مرورشده» while it was still in progress (ADR-023 §1).
 */
describe('NextMove accept writes only the day note', () => {
  const battlefieldPath = path.resolve(process.cwd(), 'src/features/battlefield/BattlefieldView.tsx');
  const source = fs.readFileSync(battlefieldPath, 'utf8');
  const start = source.indexOf('<NextMoveCard');
  const block = source.slice(start, source.indexOf('/>', start));

  it('appends the move to notes', () => {
    assert.ok(start > 0);
    assert.match(block, /notes:/);
    assert.match(block, /حرکت بعدی: \$\{move\}/);
  });

  it('never writes an autopsy field (countermeasure) into today', () => {
    assert.doesNotMatch(block, /countermeasure:/);
  });
});
