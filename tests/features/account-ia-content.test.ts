/**
 * «حساب» content and the four-destination navigation (ADR-048, replaces the «بیشتر» gateway).
 * One labelled door to the account on every width, one list inside it, one address per page,
 * and one meaning for the word «راهنما».
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { primaryDestinationOf } from '../../src/shared/layout/primaryDestinations.js';
import { isAccountSection } from '../../src/features/profile/accountSections.js';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const PROFILE_FILES = [
  'src/features/profile/ProfileSettingsView.tsx',
  'src/features/profile/components/ProfileAccountSection.tsx',
  'src/features/profile/components/ProfileSystemSection.tsx',
  'src/features/profile/components/ProfileHabitsSection.tsx',
  'src/features/profile/components/ProfileSupportSection.tsx',
];

function sources(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : [],
  );
}

describe('One door to the account (ADR-048)', () => {
  it('the last tab is «حساب», with no second account or admin button in the hub or the rail', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    assert.match(nav, /id: 'profile', label: 'حساب'/);
    for (const rel of [
      'src/shared/components/layout/Navbar.tsx',
      'src/shared/components/layout/navbar/NavbarStatusControls.tsx',
      'src/shared/components/layout/navbar/NavbarNavRail.tsx',
      'src/shared/components/layout/navbar/NavbarMobileNav.tsx',
    ]) {
      assert.doesNotMatch(read(rel), /onOpenAuthModal|onSelectTab\('admin'\)|isAdmin|بیشتر/, rel);
    }
    // The sign-in dialog signs in; it is not a second account page.
    assert.doesNotMatch(read('src/features/auth/AuthModal.tsx'), /خروج از حساب|سطح دسترسی/);
  });

  it('every page lights one primary destination', () => {
    for (const tab of ['profile', 'settings', 'help', 'support', 'archives', 'bootcamp', 'admin']) {
      assert.equal(primaryDestinationOf(tab), 'profile', tab);
    }
    assert.equal(primaryDestinationOf('cycle'), 'dashboard');
    assert.equal(primaryDestinationOf('goals'), 'goals');
    assert.equal(primaryDestinationOf('battlefield'), 'battlefield');
  });
});

describe('«حساب» content', () => {
  it('is one list of rows, not a list plus a second bar of tabs', () => {
    const src = read('src/features/profile/ProfileSettingsView.tsx');
    assert.doesNotMatch(src, /ResponsiveSubTabBar|onTouchStart/);
    for (const label of ['تنظیمات', 'سوابق فصل‌ها', 'راهنمای انضباط', 'آشنایی با اپ', 'پشتیبانی', 'مدیریت']) {
      assert.equal(src.split(`label="${label}"`).length - 1, 1, label);
    }
    assert.match(src, /userProfile\.isAdmin === true && \([\s\S]*?account-admin-entry/);
    for (const page of ['profile', 'settings', 'help', 'support']) assert.ok(isAccountSection(page), page);
    assert.equal(isAccountSection('goals'), false);
  });

  it('does not copy battlefield or path content', () => {
    for (const rel of PROFILE_FILES) {
      assert.doesNotMatch(
        read(rel),
        /onToggleHabit|entity-card-habit|CheckTile|PillarTiles|WeeklyReviewCard|GoalEndReviewCard|GoalsTodayBlock|dueQueue|TacticalHeatmap90|IncompleteDayBanner|NotificationBanner|sidePanel/,
        rel,
      );
    }
    assert.doesNotMatch(read('src/features/profile/ProfileSettingsView.tsx'), /یادآور|اعلان/);
  });

  it('season history stays reachable from the path too (ذ۱ ج)', () => {
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /سوابق فصل‌ها/);
  });
});

describe('«راهنما» means the lessons only (ADR-048)', () => {
  it('nothing else in the client is called «راهنما»', () => {
    const lessons = [
      'src/features/bootcamp/',
      'src/features/payment/',
      'src/features/profile/components/SubscriptionPanel.tsx',
      'src/features/cycles/ResetConfirmationModal.tsx',
      'src/sync/dataExport.ts',
    ];
    for (const rel of sources('src').filter((f) => !lessons.some((l) => f.startsWith(l)))) {
      const rest = read(rel).replaceAll('راهنمای انضباط', '');
      assert.doesNotMatch(rest, /راهنما(?!یی)/, rel);
    }
  });
});
