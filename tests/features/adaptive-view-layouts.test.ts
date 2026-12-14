import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

describe('Adaptive per-view layouts (BA-24 PR3)', () => {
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
  const primitives = fs.readFileSync(
    path.join(root, 'src/shared/components/layout/layoutPrimitives.css'),
    'utf8'
  );

  it('exposes layout-view / layout-view-wide / sticky aside primitives', () => {
    assert.match(primitives, /\.layout-view\b/);
    assert.match(primitives, /\.layout-view-wide\b/);
    assert.match(primitives, /\.layout-sticky-aside\b/);
  });

  it('Battlefield shares the page column with compact score strip (BA-64 — no hollow start-align)', () => {
    assert.match(battlefield, /battlefield-day-adaptive-layout/);
    assert.match(battlefield, /data-layout="page-column"/);
    assert.match(battlefield, /battlefield-day-score-strip/);
    assert.match(battlefield, /variant="strip"/);
    assert.doesNotMatch(battlefield, /max-w-2xl ms-0 me-auto/);
    assert.doesNotMatch(battlefield, /lg:grid-cols-12/);
    assert.doesNotMatch(battlefield, /battlefield-day-score-aside/);
    assert.doesNotMatch(battlefield, /layout-battlefield-desk/);
    assert.doesNotMatch(battlefield, /max-w-5xl mx-auto/);
  });

  it('Dashboard widens and starts hero two-pane at md', () => {
    assert.match(dashboard, /layout-view-wide/);
    assert.match(dashboard, /md:grid-cols-12/);
    assert.match(dashboard, /md:col-span-8/);
    assert.match(dashboard, /md:col-span-4/);
    assert.doesNotMatch(dashboard, /max-w-5xl mx-auto/);
  });

  it('Archives uses wide shell and xl dual-pane verdict/logs', () => {
    assert.match(archives, /layout-view-wide/);
    assert.match(archives, /archives-adaptive-layout/);
    // ADR-030 §6: one page column for every user tab — archives stacks in a single column.
    assert.doesNotMatch(archives, /xl:grid-cols-12/);
    assert.match(archives, /xl:col-span-5/);
    assert.match(archives, /xl:col-span-7/);
    assert.doesNotMatch(archives, /max-w-5xl mx-auto/);
  });
});
