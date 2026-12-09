import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Dashboard / Navbar presentational splits (PR8)', () => {
  it('CycleDashboardView composes overview/heatmap/analytics tabs', () => {
    const shell = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/dashboard/CycleDashboardView.tsx'),
      'utf8'
    );
    for (const name of ['DashboardOverviewTab', 'DashboardHeatmapTab', 'DashboardAnalyticsTab']) {
      assert.match(shell, new RegExp(`from '\\./components/${name}'`));
      assert.match(shell, new RegExp(`<${name}[\\s\\S]*?/>`));
      assert.ok(
        fs.existsSync(path.resolve(process.cwd(), `src/features/dashboard/components/${name}.tsx`))
      );
    }
    assert.ok(!shell.includes('زنجیره فعال'));
  });

  it('Navbar composes status controls, streak modal, and mobile nav', () => {
    const shell = fs.readFileSync(
      path.resolve(process.cwd(), 'src/shared/components/layout/Navbar.tsx'),
      'utf8'
    );
    for (const name of ['NavbarStatusControls', 'NavbarStreakInfoModal', 'NavbarMobileNav']) {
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
    assert.ok(!shell.includes('mobileBottomNavGroup'));
  });
});
