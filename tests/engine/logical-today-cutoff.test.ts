import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clampNightOwlCutoffHour,
  resolveNightOwlCutoffHour,
  getLogicalTodayDate,
  formatDateISO,
  addDaysToDate
} from '../../src/shared/utils/dateUtils.js';

describe('Night-owl logical today cutoff wiring', () => {
  describe('resolveNightOwlCutoffHour', () => {
    it('prefers profile over settings and clamps invalid values', () => {
      assert.equal(resolveNightOwlCutoffHour({ nightOwlCutoffHour: 6 }, { nightOwlCutoffHour: 2 }), 6);
      assert.equal(resolveNightOwlCutoffHour(null, { nightOwlCutoffHour: 5 }), 5);
      assert.equal(resolveNightOwlCutoffHour(undefined, undefined), 4);
      assert.equal(clampNightOwlCutoffHour(24), 4);
      assert.equal(clampNightOwlCutoffHour(-1), 4);
      assert.equal(clampNightOwlCutoffHour(3.5), 4);
      assert.equal(clampNightOwlCutoffHour(0), 0);
    });
  });

  describe('getLogicalTodayDate boundary', () => {
    it('keeps calendar yesterday when local hour is before the profile cutoff', () => {
      // 2026-12-09 05:00 local — before cutoff 6 → logical day is 2026-12-08
      const now = new Date(2026, 11, 9, 5, 0, 0);
      assert.equal(getLogicalTodayDate(6, now), '2026-12-08');
      // Same wall clock with default cutoff 4 → already past 4 → calendar today
      assert.equal(getLogicalTodayDate(4, now), '2026-12-09');
    });

    it('rolls to calendar today at and after the cutoff hour', () => {
      const atCutoff = new Date(2026, 11, 9, 6, 0, 0);
      const afterCutoff = new Date(2026, 11, 9, 6, 1, 0);
      assert.equal(getLogicalTodayDate(6, atCutoff), '2026-12-09');
      assert.equal(getLogicalTodayDate(6, afterCutoff), '2026-12-09');
    });

    it('supports late cutoffs (e.g. hour 0 never rolls back within the day)', () => {
      const midnight = new Date(2026, 11, 9, 0, 0, 0);
      assert.equal(getLogicalTodayDate(0, midnight), '2026-12-09');
      const almostMidnight = new Date(2026, 11, 9, 23, 59, 0);
      assert.equal(getLogicalTodayDate(0, almostMidnight), '2026-12-09');
    });

    it('stays consistent with addDaysToDate around month boundaries', () => {
      const justBefore = new Date(2026, 2, 1, 3, 30, 0); // Mar 1 03:30
      const logical = getLogicalTodayDate(4, justBefore);
      assert.equal(logical, '2026-02-28');
      assert.equal(addDaysToDate(logical, 1), formatDateISO(new Date(2026, 2, 1)));
    });
  });

  describe('production wiring invariants', () => {
    it('App and key views pass resolved cutoff into getLogicalTodayDate', () => {
      const root = process.cwd();
      const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
      const battlefield = fs.readFileSync(
        path.join(root, 'src/features/battlefield/BattlefieldView.tsx'),
        'utf8'
      );
      const dashboard = fs.readFileSync(
        path.join(root, 'src/features/dashboard/CycleDashboardView.tsx'),
        'utf8'
      );
      const archives = fs.readFileSync(
        path.join(root, 'src/features/archives/ArchivesView.tsx'),
        'utf8'
      );
      const createCycle = fs.readFileSync(
        path.join(root, 'src/features/cycles/CreateCycleModal.tsx'),
        'utf8'
      );
      const heatmap = fs.readFileSync(
        path.join(root, 'src/shared/components/charts/TacticalHeatmap90.tsx'),
        'utf8'
      );

      assert.match(app, /resolveNightOwlCutoffHour\(/);
      assert.match(app, /openLogicalTodayDate\(nightOwlCutoffHour\)/);
      assert.doesNotMatch(app, /const logicalToday = getLogicalTodayDate\(\)/);

      assert.match(battlefield, /resolveOpenLogicalToday\(nightOwlCutoffHour\)/);
      assert.match(dashboard, /openLogicalTodayDate\(nightOwlCutoffHour\)/);
      assert.match(archives, /openLogicalTodayDate\(nightOwlCutoffHour\)/);
      assert.match(createCycle, /openLogicalTodayDate\(nightOwlCutoffHour\)/);
      assert.match(heatmap, /openLogicalTodayDate\(nightOwlCutoffHour\)/);
    });
  });
});
