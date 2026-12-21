import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Dashboard / Navbar presentational splits (PR8)', () => {
  it('«مسیر» is one scrolling status page (no sub-tabs hiding the day map; ADR-039 §1)', () => {
    const shell = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/dashboard/CycleDashboardView.tsx'),
      'utf8'
    );
    assert.doesNotMatch(shell, /ResponsiveSubTabBar|DashboardOverviewTab|DashboardHeatmapTab|DashboardAnalyticsTab/);
    for (const role of ['PageHeader', 'HeroPanel', 'SectionHeader', 'SeasonDayMap']) {
      assert.match(shell, new RegExp(`<${role}\\b`));
    }
    assert.ok(!shell.includes('زنجیره فعال'));
  });

  it('Navbar composes status controls, streak modal, mobile nav, and nav rail', () => {
    const shell = fs.readFileSync(
      path.resolve(process.cwd(), 'src/shared/components/layout/Navbar.tsx'),
      'utf8'
    );
    for (const name of [
      'NavbarStatusControls',
      'NavbarStreakInfoModal',
      'NavbarMobileNav',
      'NavbarNavRail',
    ]) {
      assert.match(shell, new RegExp(`from '\\./navbar/${name}'`));
      assert.ok(
        fs.existsSync(
          path.resolve(process.cwd(), `src/shared/components/layout/navbar/${name}.tsx`)
        )
      );
    }
    assert.ok(shell.includes('<NavbarStatusControls'));
    assert.ok(shell.includes('<NavbarStreakInfoModal'));
    assert.ok(shell.includes('<NavbarMobileNav'));
    assert.ok(shell.includes('<NavbarNavRail'));
    assert.ok(shell.includes('useWindowSizeClass'));
    assert.ok(!shell.includes('mobileBottomNavGroup'));
    assert.ok(!shell.includes('desktopNavGroup'));
  });
});
