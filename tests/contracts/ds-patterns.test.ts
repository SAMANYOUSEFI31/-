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

/**
 * ADR-034 — one interaction language. Every <button> outside the DS bridge reads a product contract that
 * mirrors a DS component (Button, IconButton, Link, SegmentedControl/Tag, Card, List row), or lives in a
 * shell/pattern component that is itself the contract. A new hand-styled button is a regression.
 */
describe('ADR-034 every button uses a DS contract', () => {
  const CONTRACT = /btn-contract-|option-contract|card-link-contract|row-contract|entity-card-habit|bsh-btn|[A-Z_]+_CLASS\b/;
  // Shell chrome and shared patterns: their own markup IS the contract (documented in DESIGN_SYSTEM.md §4).
  const PATTERN_FILES = new Set([
    'src/shared/components/layout/Navbar.tsx',
    'src/shared/components/layout/ResponsiveSubTabBar.tsx',
    'src/shared/components/layout/Disclosure.tsx',
    'src/shared/components/layout/navbar/NavbarMobileNav.tsx',
    'src/shared/components/layout/navbar/NavbarNavRail.tsx',
    'src/shared/components/layout/navbar/NavbarStatusControls.tsx',
    'src/shared/components/overlay/OverflowMenu.tsx',
    'src/shared/components/feedback/InfoTip.tsx',
    'src/shared/components/charts/TacticalHeatmap90.tsx',
    // Plan cards: pricing/VIP surface is owner-only (red line); styled in place, not migrated.
    'src/features/payment/PaymentModal.tsx',
  ]);
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = `${dir}/${e.name}`;
      return e.isDirectory() ? walk(p) : p.endsWith('.tsx') ? [p] : [];
    });
  const tagAttrs = (s: string, i: number) => {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0 && s[j - 1] !== '=') return s.slice(i, j);
    }
    return s.slice(i);
  };

  it('no hand-styled <button> outside the pattern files', () => {
    const offenders: string[] = [];
    for (const f of walk('src')) {
      if (f.startsWith('src/design-system/') || PATTERN_FILES.has(f)) continue;
      const s = read(f);
      for (const m of s.matchAll(/<button\b/g)) {
        const attrs = tagAttrs(s, m.index! + 7);
        if (!CONTRACT.test(attrs)) offenders.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it('every text field reads the one field contract (DS TextField/Textarea/Select)', () => {
    const offenders: string[] = [];
    for (const f of walk('src')) {
      if (f.startsWith('src/design-system/')) continue;
      const s = read(f);
      for (const m of s.matchAll(/<(input|textarea|select)\b/g)) {
        const attrs = tagAttrs(s, m.index! + m[0].length);
        if (/type="(checkbox|radio|hidden|file)"/.test(attrs)) continue;
        if (!/field-contract/.test(attrs)) offenders.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
      }
    }
    assert.deepEqual(offenders, []);
    // iOS Safari zooms into any field under 16px on focus: the contract pins 16px.
    assert.match(read('src/styles/tokens.css'), /\.field-contract \{[^}]*font-size: var\(--font-size-16\)/);
  });

  it('a one-sided divider (border-t + border-standard) draws one side, not a box', () => {
    const css = read('src/styles/tokens.css');
    assert.match(css, /:is\(\.border-standard, \.border-subtle, \.border-control\):is\(\.border-t, \.border-b, \.border-s, \.border-e, \.border-x, \.border-y\) \{ border-width: 0 !important; \}/);
    assert.match(css, /:is\(\.border-t, \.border-y\) \{ border-block-start-width: var\(--border-width-thin\) !important; \}/);
  });

  it('a dialog never puts focus on an optional field when it opens', () => {
    const hook = read('src/shared/hooks/useModalAccessibility.ts');
    assert.match(hook, /hasAttribute\('required'\)/);
    assert.match(hook, /activeElement === container/);
  });

  it('selection inside option pickers is neutral and driven by ARIA state', () => {
    const css = read('src/styles/tokens.css');
    assert.match(css, /\.option-contract\[aria-pressed='true'\][\s\S]*?background-color: var\(--bg-selected\)/);
    for (const f of ['src/features/goals/DimensionChips.tsx', 'src/features/goals/WeekdayPicker.tsx', 'src/features/autopsy/AutopsyModal.tsx']) {
      assert.match(read(f), /option-contract/, f);
    }
  });
});
