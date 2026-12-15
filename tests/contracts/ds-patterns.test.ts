/**
 * ADR-033 — shared UI patterns that replaced hand-built copies (ds-gaps §7).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('ADR-033 shared patterns', () => {
  it('«⋯» is a real menu: role=menu/menuitem, Escape via the modal stack, outside press closes', () => {
    const src = read('src/shared/components/overlay/OverflowMenu.tsx');
    assert.match(src, /role="menu"/);
    assert.match(src, /role="menuitem"/);
    assert.match(src, /aria-haspopup="menu"/);
    assert.match(src, /pushModal\(token\)/);
    assert.match(src, /isModalTopmost\(token\)/);
    assert.match(src, /'pointerdown'/);
    assert.match(read('src/features/goals/GoalsTodayBlock.tsx'), /<OverflowMenu/);
  });

  it('battlefield view-state banners are one InlineNotice (no hand-built copies)', () => {
    const bf = read('src/features/battlefield/BattlefieldView.tsx');
    for (const id of ['battlefield-future-banner', 'battlefield-before-start-banner', 'battlefield-past-banner', 'battlefield-archived-banner']) {
      assert.match(bf, new RegExp(`<InlineNotice\\s+id="${id}"`), id);
    }
    // Archived is a neutral read-only fact, not «resolved» purple; the state is stated once.
    const archived = bf.slice(bf.indexOf('id="battlefield-archived-banner"'), bf.indexOf('showMissedDayReview ?'));
    assert.doesNotMatch(archived, /resolved/);
    assert.doesNotMatch(archived, /سوابق قفل‌شده/);
  });

  it('optional in-card sections use Disclosure (aria-expanded + aria-controls)', () => {
    const d = read('src/shared/components/layout/Disclosure.tsx');
    assert.match(d, /aria-expanded=\{open\}/);
    assert.match(d, /aria-controls=\{panel\}/);
  });

  it('selection is neutral in nav and tabs (never brand)', () => {
    for (const f of [
      'src/shared/components/layout/navbar/NavbarMobileNav.tsx',
      'src/shared/components/layout/navbar/NavbarNavRail.tsx',
      'src/shared/components/layout/ResponsiveSubTabBar.tsx',
    ]) {
      const src = read(f);
      assert.doesNotMatch(src, /text-brand|bg-brand-subtle/, f);
      assert.match(src, /bg-selected/, f);
    }
  });

  it('a missed row is muted by role, not by raw opacity', () => {
    assert.doesNotMatch(read('src/features/goals/GoalsTodayBlock.tsx'), /opacity-80/);
  });
});
