import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// M3 (ADR-025): the court hand-off became the cycle-end review CTA. It shows only when the
// review is due (period over or ended early, no review yet) and opens the review directly.
describe('Dashboard cycle-end review hand-off', () => {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/dashboard/CycleDashboardView.tsx'),
    'utf8'
  );

  it('exposes a CTA to the cycle-end review when it is due', () => {
    assert.match(source, /dashboard-cycle-end-review-btn/);
    assert.match(source, /مرور پایان چرخه/);
    assert.match(source, /isCycleEndReviewDue\(currentCycle, reviews, logicalToday\)/);
    assert.match(source, /onOpenCycleEndReview\(currentCycle\.id\)/);
    assert.doesNotMatch(source, /رفتن به دیوان/);
  });
});
