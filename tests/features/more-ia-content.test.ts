/**
 * More tab content vs locked IA §۴.۴ (owner ذ).
 * The tab is a gateway plus settings: profile, settings, and same-style shortcuts
 * to archives, the discipline guide, and admin when the role allows.
 * It does not copy the battlefield or the command room, tick habits, or show due banners.
 * Notifications stay out of this gateway (ذ۵ الف); the v1 slot is settings, and S6 is not built.
 * Archive stays reachable here; command keeps «همهٔ فصل‌ها» (ذ۱ ج). The tab label stays «بیشتر» (ذ۴ الف).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const PROFILE_FILES = [
  'src/features/profile/ProfileSettingsView.tsx',
  'src/features/profile/components/ProfileAccountSection.tsx',
  'src/features/profile/components/ProfileSystemSection.tsx',
  'src/features/profile/components/ProfileHabitsSection.tsx',
  'src/features/profile/components/ProfileSupportSection.tsx',
];

describe('More tab IA content (owner ذ)', () => {
  it('keeps the fourth tab label «بیشتر»', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    assert.match(nav, /id: 'profile', label: 'بیشتر'/);
  });

  it('opens archives, the guide, and role-gated admin through one gateway row', () => {
    const src = read('src/features/profile/ProfileSettingsView.tsx');
    assert.match(src, /function MoreGatewayLink/);
    // «اهداف» is a main tab (four-tab IA, PRD 3.1): no second door to it here.
    assert.doesNotMatch(src, /more-tab-goals-entry/);
    assert.match(src, /id="more-tab-archives-entry"/);
    assert.match(src, /id="more-tab-bootcamp-entry"/);
    assert.match(src, /id="more-tab-admin-entry"/);
    assert.match(src, /label="سوابق فصل‌ها"/);
    assert.match(src, /label="راهنمای انضباط"/);
    assert.match(src, /label="مدیریت"/);
    assert.match(src, /userProfile\.isAdmin === true && \([\s\S]*?more-tab-admin-entry/);
    assert.doesNotMatch(src, /راهنمای انضباط ماهانه|مرکز تنظیمات و خدمات/);
    assert.equal((src.match(/<MoreGatewayLink /g) || []).length, 3);

    const account = read('src/features/profile/components/ProfileAccountSection.tsx');
    assert.doesNotMatch(account, /onNavigateToAdmin|پنل مدیریت/);
  });

  it('does not copy battlefield or command execution onto More', () => {
    for (const rel of PROFILE_FILES) {
      const src = read(rel);
      assert.doesNotMatch(
        src,
        /onToggleHabit|entity-card-habit|CheckTile|PillarTiles|WeeklyReviewCard|GoalEndReviewCard|GoalsTodayBlock|dueQueue|TacticalHeatmap90|IncompleteDayBanner|NotificationBanner|sidePanel/,
        rel,
      );
    }
    const view = read('src/features/profile/ProfileSettingsView.tsx');
    assert.doesNotMatch(view, /یادآور|اعلان/);
  });

  it('keeps the command-room cycle shortcut beside the More archive entry (ذ۱ ج)', () => {
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /همهٔ فصل‌ها/);
    assert.match(read('src/features/profile/ProfileSettingsView.tsx'), /سوابق فصل‌ها/);
  });
});
