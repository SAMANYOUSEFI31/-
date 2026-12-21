import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findOverlappingCycle, validateCycleDates } from '../../shared/engine/cycleValidation.js';
import type { Cycle } from '../../shared/types.js';

function cycle(partial: Partial<Cycle> & Pick<Cycle, 'id' | 'title' | 'startDate'>): Cycle {
  return {
    endDate: partial.endDate || '2026-11-29',
    targetTheme: 'تم',
    inheritedStreak: 0,
    isArchived: false,
    reportRead: false,
    ...partial
  };
}

describe('Create-cycle overlap validation vs archived peers', () => {
  it('ignores archived cycles when proposing a new range', () => {
    const existing = [
      cycle({
        id: 'archived-old',
        title: 'نبرد تمام‌شده',
        startDate: '2026-09-01',
        endDate: '2026-11-29',
        isArchived: true,
        reportRead: true
      })
    ];

    assert.equal(
      findOverlappingCycle('2026-09-15', '2026-12-13', existing),
      undefined
    );
    const validation = validateCycleDates('2026-09-15', '2026-12-13', existing);
    assert.equal(validation.isValid, true);
  });

  it('still blocks overlap with a live non-archived cycle', () => {
    const existing = [
      cycle({
        id: 'live',
        title: 'نبرد جاری',
        startDate: '2026-09-01',
        endDate: '2026-11-29',
        isArchived: false
      })
    ];

    const hit = findOverlappingCycle('2026-09-15', '2026-12-13', existing);
    assert.ok(hit);
    assert.equal(hit!.id, 'live');
    const validation = validateCycleDates('2026-09-15', '2026-12-13', existing);
    assert.equal(validation.isValid, false);
  });

  // P1 (ADR-026 §3): Archives no longer has its own create form; it opens the shared
  // CreateCycleModal, whose overlap check is findOverlappingCycle (archived peers excluded).
  it('the one create-cycle overlap check skips archived peers', () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), 'shared/engine/cycleValidation.ts'),
      'utf8'
    );
    assert.match(src, /!c\.isArchived/);
    const archives = fs.readFileSync(
      path.join(process.cwd(), 'src/features/archives/ArchivesView.tsx'),
      'utf8'
    );
    assert.doesNotMatch(archives, /findOverlappingCycle|proposedStart <= cEnd/);
  });

  it('engine overlap filter excludes isArchived peers', () => {
    const engine = fs.readFileSync(
      path.join(process.cwd(), 'shared/engine/bushidoCalculations.ts'),
      'utf8'
    );
    assert.match(engine, /c\.id !== cycle\.id && !c\.isArchived/);
  });
});
