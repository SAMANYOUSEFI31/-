import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveBattlefieldArrowDayDelta } from '../../src/features/battlefield/dayNavKeyboard.ts';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Wave 4 UX craft and WCAG floors', () => {
  it('home ticks offer a 10s Undo on the same page without a confirm modal', () => {
    const view = read('src/features/battlefield/BattlefieldView.tsx');
    const undo = read('src/features/goals/UndoNotice.tsx');
    assert.match(view, /useUndoNotice/);
    // ADR-039: Undo sits in place, at the end of the pillars section header (no floating toast).
    assert.match(view, /id="battlefield-pillar-undo-btn"/);
    assert.match(view, /undo\.show/);
    assert.match(undo, /UNDO_WINDOW_MS = 10_000/);
    assert.doesNotMatch(view, /آیا مطمئنی/);
  });

  it('habit ticks stay click/up-event, not pointer-down', () => {
    const tiles = read('src/features/battlefield/components/PillarTiles.tsx');
    const roles = read('src/design-system/components/Roles.tsx');
    assert.match(tiles, /onClick=\{\(\) => onToggle\(habit\.key\)\}/);
    assert.match(roles, /aria-pressed=\{checked\}/);
    assert.doesNotMatch(tiles + roles, /onPointerDown|onMouseDown|onTouchStart/);
  });

  it('swipe day change has prev/next buttons, and RTL arrows move the day', () => {
    const nav = read('src/features/battlefield/components/BattlefieldDayNavigator.tsx');
    assert.match(nav, /battlefield-prev-day-btn/);
    assert.match(nav, /battlefield-next-day-btn/);
    const fake = { altKey: false, ctrlKey: false, metaKey: false, target: null };
    assert.equal(resolveBattlefieldArrowDayDelta({ ...fake, key: 'ArrowLeft' }, 'rtl'), 1);
    assert.equal(resolveBattlefieldArrowDayDelta({ ...fake, key: 'ArrowRight' }, 'rtl'), -1);
    assert.equal(
      resolveBattlefieldArrowDayDelta({ ...fake, key: 'ArrowLeft', altKey: true }, 'rtl'),
      null
    );
  });

  it('remaining interactive targets that were under 44px now meet the floor', () => {
    const css = read('src/design-system/patterns.css');
    assert.match(read('src/features/goals/WeekdayPicker.tsx'), /<OptionButton layout="day"/);
    assert.match(css, /\.ds-option-day, [^{]+\{[^}]*min-block-size: var\(--control-md\)/);
    for (const file of [
      'design-system/components/Roles',
      'shared/components/pwa/PwaInstallBanner',
      'shared/components/pwa/IosInstallTip',
      'features/auth/components/AuthLoginPanel',
    ]) assert.match(read(`src/${file}.tsx`), /<Button variant="icon"/);
    assert.match(css, /\.ds-action\.btn-contract-icon\s*\{[^}]*inline-size: var\(--touch-target-min\);[^}]*min-block-size: var\(--touch-target-min\)/);
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /<Button variant="primary"\s+id="dashboard-cycle-end-review-btn"/);
    assert.match(css, /\.ds-action,[^{]+\{[^}]*min-block-size: var\(--layout-action-size\)/);
  });

  it('heatmap and goal calendar mark status beyond color, week starts Saturday', () => {
    // Day map: shape as well as color (solid / dot / hollow / dashed / ring), and a label per cell.
    const heat = read('src/shared/components/charts/SeasonDayMap.tsx');
    assert.match(heat, /aria-label=\{`روز \$\{n\(d\.day\)\}/);
    const dayCss = read('src/design-system/patterns.css');
    assert.match(dayCss, /\.ds-day-cell\[data-state='unlogged'\] \{[^}]*border-style: dashed/);
    assert.match(dayCss, /\.ds-day-cell\[data-state='mastery'\]::after/);
    const cal = read('src/features/goals/GoalDayKindCalendar.tsx');
    assert.match(cal, /WEEK_ORDER = \[6, 0, 1, 2, 3, 4, 5\]/);
    assert.match(cal, /هفته از شنبه شروع می‌شود/);
    assert.match(cal, /isoToJalali\(date\)\[2\]/);
    assert.match(cal, /✓/);
    assert.doesNotMatch(cal, /date\.slice\(-2\)/);
  });

  it('loading skeleton is busy, notes distinguish local save from sync, PWA copy stays honest', () => {
    const skeleton = read('src/shared/components/feedback/ViewLoadingSkeleton.tsx');
    assert.match(skeleton, /aria-busy="true"/);
    const view = read('src/features/battlefield/BattlefieldView.tsx');
    assert.match(view, /روی این دستگاه ذخیره شد/);
    assert.match(view, /همگام شد/);
    assert.match(view, /battlefield-offline-status/);
    assert.match(view, /نمونه \(فقط‌خواندنی\)/);
    assert.match(view, /lastSyncDateRef\.current/);
    assert.match(view, /isDateBeforeCycleStart\(cycle, notesDate\)/);
    const pwa = read('src/shared/components/pwa/PwaInstallBanner.tsx');
    const ios = read('src/shared/components/pwa/IosInstallTip.tsx');
    assert.match(pwa, /یادآور آفلاین نمی‌فرستد/);
    assert.match(ios, /یادآور آفلاین در تب Safari نمی‌سازد/);
  });

  it('Today stays the tick path: one day status panel, no goal tree, no purchase CTA on the view', () => {
    const view = read('src/features/battlefield/BattlefieldView.tsx');
    assert.match(view, /<DayStatusHero /);
    assert.doesNotMatch(view, /CreateGoal|GoalTree|PaymentModal/);
  });

  it('BENCHMARKS.md separates floors from taste and links existing SSOT', () => {
    const bench = read('BENCHMARKS.md');
    assert.match(bench, /کف قابل‌اندازه‌گیری/);
    assert.match(bench, /سلیقه/);
    assert.match(bench, /docs\/current\/ux-shell\.md/);
    assert.match(bench, /design-system\/03-color\.md/);
    assert.doesNotMatch(bench, /توقف موجه و فریز شخصی/);
  });
});
