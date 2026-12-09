import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Dashboard ready_for_court handoff', () => {
  const dashboardPath = path.resolve(
    process.cwd(),
    'src/features/dashboard/CycleDashboardView.tsx'
  );
  const source = fs.readFileSync(dashboardPath, 'utf8');

  it('exposes a calm CTA to archives/court when the cycle is ready for verdict', () => {
    assert.match(source, /dashboard-go-to-court-btn/);
    assert.match(source, /رفتن به دیوان/);
    assert.match(source, /ready_for_court/);
    assert.match(source, /onNavigateTab\('archives'\)/);
  });
});
