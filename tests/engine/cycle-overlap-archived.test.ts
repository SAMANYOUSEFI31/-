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

describe('Create-cycle overlap validation: archiving never frees days (ADR-046 §4)', () => {
  it('an archived season still owns its range; the day after it is free', () => {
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
      findOverlappingCycle('2026-11-28', '2027-02-25', existing)?.id,
      'archived-old'
    );
    assert.equal(validateCycleDates('2026-11-28', '2027-02-25', existing).isValid, false);
    assert.equal(validateCycleDates('2026-11-30', '2027-02-27', existing).isValid, true);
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
  // CreateCycleModal, whose overlap check is findOverlappingCycle.
  it('one overlap check, and it never reads the archive flag', () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), 'shared/engine/cycleValidation.ts'),
      'utf8'
    );
    assert.doesNotMatch(src, /isArchived/);
    const archives = fs.readFileSync(
      path.join(process.cwd(), 'src/features/archives/ArchivesView.tsx'),
      'utf8'
    );
    assert.doesNotMatch(archives, /findOverlappingCycle|proposedStart <= cEnd/);
  });
});
